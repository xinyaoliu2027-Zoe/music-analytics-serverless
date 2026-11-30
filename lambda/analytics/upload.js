/**
 * Analytics Upload Handler
 * Handles the initial upload request and generates presigned URL for S3
 */

const AWS = require('aws-sdk');
const { v4: uuidv4 } = require('uuid');
const { getDbConnection, closeDbConnection } = require('/opt/nodejs/shared/database');

const s3 = new AWS.S3();

exports.handler = async (event) => {
    console.log('Upload request received:', JSON.stringify(event));
    
    let connection;
    
    try {
        let rawBody = event.body;
        if (event.isBase64Encoded) {
            rawBody = Buffer.from(rawBody, 'base64').toString('utf-8');
        }
        const body = JSON.parse(rawBody);
        const userId = body.userId;
        const fileName = body.fileName;
        
        if (!userId || !fileName) {
            return {
                statusCode: 400,
                headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({ error: 'userId and fileName are required' })
            };
        }
        
        // Validate file extension
        if (!fileName.toLowerCase().endsWith('.csv')) {
            return {
                statusCode: 400,
                headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({ error: 'Only CSV files are supported' })
            };
        }
        
        // Generate unique job ID and S3 key
        const jobId = `analytics-${uuidv4()}`;
        const s3Key = `listening-history/${userId}/${jobId}/${fileName}`;
        
        // Connect to database
        connection = await getDbConnection();
        
        // Create upload job record
        await connection.execute(
            `INSERT INTO upload_jobs (job_id, user_id, file_name, s3_key, status)
             VALUES (?, ?, ?, ?, 'pending')`,
            [jobId, userId, fileName, s3Key]
        );
        
        // Generate presigned URL for upload
        const presignedUrl = s3.getSignedUrl('putObject', {
            Bucket: process.env.S3_BUCKET_NAME,
            Key: s3Key,
            Expires: 300, // 5 minutes
            ContentType: 'text/csv'
        });
        
        return {
            statusCode: 200,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
                jobId,
                uploadUrl: presignedUrl,
                message: 'Upload URL generated. File processing will start automatically after upload.'
            })
        };
        
    } catch (error) {
        console.error('Error in upload handler:', error);
        return {
            statusCode: 500,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
                error: 'Failed to process upload request',
                message: error.message
            })
        };
    } finally {
        if (connection) {
            await closeDbConnection(connection);
        }
    }
};
