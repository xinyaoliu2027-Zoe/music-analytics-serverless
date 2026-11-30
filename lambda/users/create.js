/**
 * User Creation Handler
 */

const { v4: uuidv4 } = require('uuid');
const { getDbConnection, closeDbConnection } = require('/opt/nodejs/shared/database');

exports.handler = async (event) => {
    console.log('Create user request received:', JSON.stringify(event));
    
    let connection;
    
    try {
        const body = JSON.parse(event.body);
        const username = body.username;
        const email = body.email;
        const preferences = body.preferences || [];
        
        if (!username || !email) {
            return {
                statusCode: 400,
                headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({ error: 'username and email are required' })
            };
        }
        
        // Generate user ID
        const userId = `user_${uuidv4().substring(0, 8)}`;
        
        // Connect to database
        connection = await getDbConnection();
        
        // Create user
        await connection.execute(
            'INSERT INTO users (user_id, username, email) VALUES (?, ?, ?)',
            [userId, username, email]
        );
        
        // Insert user preferences if provided
        if (preferences) {
            // Handle both object {energy: 0.8, danceability: 0.7} and array formats
            const prefsArray = Array.isArray(preferences) 
                ? preferences 
                : Object.entries(preferences).map(([type, value]) => ({ type, value, weight: 1.0 }));
            
            for (const pref of prefsArray) {
                await connection.execute(
                    `INSERT INTO user_preferences (user_id, preference_type, preference_value, weight)
                     VALUES (?, ?, ?, ?)`,
                    [userId, pref.type, pref.value, pref.weight || 1.0]
                );
            }
        }
        
        return {
            statusCode: 201,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
                userId,
                username,
                email,
                message: 'User created successfully'
            })
        };
        
    } catch (error) {
        console.error('Error creating user:', error);
        
        if (error.code === 'ER_DUP_ENTRY') {
            return {
                statusCode: 409,
                headers: {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*'
                },
                body: JSON.stringify({
                    error: 'User already exists',
                    message: 'Username or email already registered'
                })
            };
        }
        
        return {
            statusCode: 500,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
                error: 'Failed to create user',
                message: error.message
            })
        };
    } finally {
        if (connection) {
            await closeDbConnection(connection);
        }
    }
};
