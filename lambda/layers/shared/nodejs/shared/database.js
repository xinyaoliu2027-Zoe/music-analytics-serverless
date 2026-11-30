/**
 * Shared database connection utilities
 */

const mysql = require('mysql2/promise');

let connection = null;

/**
 * Get database connection
 */
async function getDbConnection() {
    if (connection) {
        try {
            await connection.ping();
            return connection;
        } catch (error) {
            console.log('Connection lost, reconnecting...');
            connection = null;
        }
    }
    
    const config = {
        host: process.env.DB_HOST,
        port: parseInt(process.env.DB_PORT || '3306'),
        user: process.env.DB_USER || 'admin',
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME || 'music_platform',
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        enableKeepAlive: true,
        keepAliveInitialDelay: 0
    };
    
    console.log(`Connecting to database at ${config.host}:${config.port}`);
    
    try {
        connection = await mysql.createConnection(config);
        console.log('Database connection established');
        return connection;
    } catch (error) {
        console.error('Database connection error:', error.message);
        throw new Error('Failed to connect to database');
    }
}

/**
 * Close database connection
 */
async function closeDbConnection(conn) {
    if (conn) {
        try {
            await conn.end();
            console.log('Database connection closed');
        } catch (error) {
            console.error('Error closing connection:', error.message);
        }
    }
}

/**
 * Execute a query with error handling
 */
async function executeQuery(conn, query, params = []) {
    try {
        const [rows] = await conn.execute(query, params);
        return rows;
    } catch (error) {
        console.error('Query execution error:', error.message);
        throw error;
    }
}

module.exports = {
    getDbConnection,
    closeDbConnection,
    executeQuery
};
