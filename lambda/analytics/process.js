/**
 * Operation 2: Listening History Analytics Pipeline
 * 
 * This Lambda function performs non-trivial server-side operations:
 * 1. Retrieves uploaded CSV file from S3
 * 2. Parses and validates listening history data
 * 3. Computes behavioral analytics:
 *    - Peak listening hours
 *    - Top genres by play count
 *    - Listening trends over time
 *    - Genre distribution percentages
 * 4. Persists analytics to RDS
 * 5. Stores raw listening history
 * 
 * Triggered automatically when CSV file is uploaded to S3
 */

const AWS = require('aws-sdk');
const { parse } = require('csv-parse/sync');
const { getDbConnection, closeDbConnection } = require('/opt/nodejs/shared/database');

const s3 = new AWS.S3();

exports.handler = async (event) => {
    console.log('S3 event received:', JSON.stringify(event));
    
    let connection;
    
    try {
        // Extract S3 information from event
        const s3Event = event.Records[0].s3;
        const bucket = s3Event.bucket.name;
        const key = decodeURIComponent(s3Event.object.key.replace(/\+/g, ' '));
        
        console.log(`Processing file: ${bucket}/${key}`);
        
        // Extract job ID from S3 key
        const jobIdMatch = key.match(/analytics-([a-f0-9-]+)/);
        if (!jobIdMatch) {
            console.error('Could not extract job ID from S3 key');
            return;
        }
        const jobId = `analytics-${jobIdMatch[1]}`;
        
        // Connect to database
        connection = await getDbConnection();
        
        // Update job status to processing
        await connection.execute(
            `UPDATE upload_jobs SET status = 'processing', started_at = CURRENT_TIMESTAMP WHERE job_id = ?`,
            [jobId]
        );
        
        // Get job details
        const [jobRows] = await connection.execute(
            'SELECT user_id, file_name FROM upload_jobs WHERE job_id = ?',
            [jobId]
        );
        
        if (jobRows.length === 0) {
            throw new Error(`Job ${jobId} not found`);
        }
        
        const userId = jobRows[0].user_id;
        
        // Step 1: Download CSV from S3
        console.log('Downloading CSV from S3...');
        const s3Object = await s3.getObject({ Bucket: bucket, Key: key }).promise();
        const csvContent = s3Object.Body.toString('utf-8');
        
        // Step 2: Parse CSV
        console.log('Parsing CSV data...');
        const records = parse(csvContent, {
            columns: true,
            skip_empty_lines: true,
            trim: true
        });
        
        console.log(`Parsed ${records.length} records`);
        
        // Step 3: Validate and normalize data
        console.log('Validating and storing listening history...');
        const listeningData = await storeListeningHistory(connection, userId, records, jobId);
        
        // Step 4: Compute analytics
        console.log('Computing analytics...');
        
        // 4a. Peak listening hours
        const peakHours = await computePeakListeningHours(connection, userId, listeningData);
        await saveAnalytics(connection, userId, 'peak_hours', 'all_time', peakHours);
        
        // 4b. Top genres
        const topGenres = await computeTopGenres(connection, userId, listeningData);
        await saveAnalytics(connection, userId, 'top_genres', 'all_time', topGenres);
        
        // 4c. Listening trends
        const weeklyTrend = computeWeeklyTrend(listeningData);
        await saveAnalytics(connection, userId, 'trend', 'weekly', weeklyTrend);
        
        const monthlyTrend = computeMonthlyTrend(listeningData);
        await saveAnalytics(connection, userId, 'trend', 'monthly', monthlyTrend);
        
        // 4d. Genre distribution
        const genreDistribution = computeGenreDistribution(topGenres);
        await saveAnalytics(connection, userId, 'distribution', 'all_time', genreDistribution);
        
        // Update job status to completed
        await connection.execute(
            `UPDATE upload_jobs 
             SET status = 'completed', 
                 records_processed = ?, 
                 completed_at = CURRENT_TIMESTAMP 
             WHERE job_id = ?`,
            [records.length, jobId]
        );
        
        console.log(`Analytics processing completed for job ${jobId}`);
        
        return {
            statusCode: 200,
            body: JSON.stringify({
                message: 'Analytics processed successfully',
                jobId,
                recordsProcessed: records.length
            })
        };
        
    } catch (error) {
        console.error('Error processing analytics:', error);
        
        // Update job status to failed
        if (connection && jobId) {
            try {
                await connection.execute(
                    `UPDATE upload_jobs 
                     SET status = 'failed', 
                         error_message = ?,
                         completed_at = CURRENT_TIMESTAMP 
                     WHERE job_id = ?`,
                    [error.message, jobId]
                );
            } catch (dbError) {
                console.error('Error updating job status:', dbError);
            }
        }
        
        throw error;
    } finally {
        if (connection) {
            await closeDbConnection(connection);
        }
    }
};

/**
 * Store listening history records in database
 */
async function storeListeningHistory(connection, userId, records, batchId) {
    const listeningData = [];
    
    for (const record of records) {
        try {
            // Expected CSV columns: track_name, artist_name, played_at, duration_ms
            // Support multiple CSV formats
            const trackName = record.track_name || record.trackName || record['Track Name'] || record.track;
            const artistName = record.artist_name || record.artistName || record['Artist Name'] || record.artist;
            const playedAt = record.played_at || record.playedAt || record['Played At'] || record.timestamp || record.date;
            const durationMs = parseInt(record.duration_ms || record.durationMs || record.duration || 0);
            
            if (!trackName || !artistName || !playedAt) {
                console.warn('Skipping invalid record:', record);
                continue;
            }
            
            // Parse timestamp
            const playedDate = new Date(playedAt);
            if (isNaN(playedDate.getTime())) {
                console.warn('Invalid timestamp:', playedAt);
                continue;
            }
            
            // Store in database
            await connection.execute(
                `INSERT INTO listening_history 
                 (user_id, track_name, artist_name, played_at, duration_ms, upload_batch_id)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [userId, trackName, artistName, playedDate, durationMs, batchId]
            );
            
            listeningData.push({
                trackName,
                artistName,
                playedAt: playedDate,
                durationMs
            });
            
        } catch (error) {
            console.error('Error storing record:', error.message);
        }
    }
    
    return listeningData;
}

/**
 * Compute peak listening hours
 */
async function computePeakListeningHours(connection, userId, listeningData) {
    const hourCounts = new Array(24).fill(0);
    
    // Count plays per hour
    listeningData.forEach(item => {
        const hour = item.playedAt.getHours();
        hourCounts[hour]++;
    });
    
    // Get top 5 peak hours
    const peakHours = hourCounts
        .map((count, hour) => ({ hour, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);
    
    return peakHours;
}

/**
 * Compute top genres (using artist as proxy for genre)
 */
async function computeTopGenres(connection, userId, listeningData) {
    // Count by artist (as proxy for genre)
    const artistCounts = {};
    
    listeningData.forEach(item => {
        const artist = item.artistName;
        artistCounts[artist] = (artistCounts[artist] || 0) + 1;
    });
    
    // Convert to array and sort
    const topArtists = Object.entries(artistCounts)
        .map(([artist, count]) => ({ artist, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    
    // Try to get actual genres from database
    const topGenres = [];
    
    for (const item of topArtists) {
        try {
            const [genreRows] = await connection.execute(
                `SELECT DISTINCT tg.genre, COUNT(*) as count
                 FROM tracks t
                 JOIN track_genres tg ON t.track_id = tg.track_id
                 WHERE t.artist LIKE ?
                 GROUP BY tg.genre
                 LIMIT 1`,
                [`%${item.artist}%`]
            );
            
            if (genreRows.length > 0) {
                topGenres.push({
                    genre: genreRows[0].genre,
                    count: item.count
                });
            } else {
                // Fallback to artist name
                topGenres.push({
                    genre: item.artist,
                    count: item.count
                });
            }
        } catch (error) {
            console.error('Error fetching genre:', error.message);
            topGenres.push({
                genre: item.artist,
                count: item.count
            });
        }
    }
    
    return topGenres;
}

/**
 * Compute weekly listening trend
 */
function computeWeeklyTrend(listeningData) {
    const weeklyCounts = {};
    
    listeningData.forEach(item => {
        const date = item.playedAt;
        const weekKey = getWeekKey(date);
        weeklyCounts[weekKey] = (weeklyCounts[weekKey] || 0) + 1;
    });
    
    return Object.entries(weeklyCounts)
        .map(([week, count]) => ({ week, count }))
        .sort((a, b) => a.week.localeCompare(b.week));
}

/**
 * Compute monthly listening trend
 */
function computeMonthlyTrend(listeningData) {
    const monthlyCounts = {};
    
    listeningData.forEach(item => {
        const date = item.playedAt;
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        monthlyCounts[monthKey] = (monthlyCounts[monthKey] || 0) + 1;
    });
    
    return Object.entries(monthlyCounts)
        .map(([month, count]) => ({ month, count }))
        .sort((a, b) => a.month.localeCompare(b.month));
}

/**
 * Compute genre distribution percentages
 */
function computeGenreDistribution(topGenres) {
    const totalPlays = topGenres.reduce((sum, g) => sum + g.count, 0);
    
    return topGenres.map(genre => ({
        genre: genre.genre,
        percentage: totalPlays > 0 ? (genre.count / totalPlays * 100).toFixed(2) : 0
    }));
}

/**
 * Save analytics to database
 */
async function saveAnalytics(connection, userId, type, period, data) {
    await connection.execute(
        `INSERT INTO listening_analytics (user_id, analytics_type, analytics_period, analytics_data)
         VALUES (?, ?, ?, ?)`,
        [userId, type, period, JSON.stringify(data)]
    );
}

/**
 * Get week key for grouping (ISO week)
 */
function getWeekKey(date) {
    const year = date.getFullYear();
    const weekNum = getWeekNumber(date);
    return `${year}-W${String(weekNum).padStart(2, '0')}`;
}

/**
 * Get ISO week number
 */
function getWeekNumber(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}
