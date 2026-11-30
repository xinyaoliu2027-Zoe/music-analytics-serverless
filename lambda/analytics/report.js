/**
 * Analytics Report Handler
 * Returns computed analytics for a user
 */

const { getDbConnection, closeDbConnection } = require('/opt/nodejs/shared/database');

exports.handler = async (event) => {
    console.log('Analytics report request received:', JSON.stringify(event));
    
    let connection;
    
    try {
        const userId = event.queryStringParameters?.userId;
        
        if (!userId) {
            return {
                statusCode: 400,
                headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({ error: 'userId is required' })
            };
        }
        
        // Connect to database
        connection = await getDbConnection();
        
        // Fetch all analytics for the user
        const [analyticsRows] = await connection.execute(
            `SELECT analytics_type, analytics_period, analytics_data, computed_at
             FROM listening_analytics
             WHERE user_id = ?
             ORDER BY computed_at DESC`,
            [userId]
        );
        
        if (analyticsRows.length === 0) {
            return {
                statusCode: 404,
                headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({
                    message: 'No analytics found for this user. Please upload listening history first.'
                })
            };
        }
        
        // Organize analytics by type
        const report = {
            userId,
            peakListeningHours: [],
            topGenres: [],
            listeningTrend: {
                weekly: [],
                monthly: []
            },
            genreDistribution: [],
            lastUpdated: null
        };
        
        // Get the most recent analytics for each type
        const latestAnalytics = {};
        
        analyticsRows.forEach(row => {
            const key = `${row.analytics_type}_${row.analytics_period || 'all_time'}`;
            if (!latestAnalytics[key] || row.computed_at > latestAnalytics[key].computed_at) {
                latestAnalytics[key] = row;
            }
        });
        
        // Populate report
        Object.values(latestAnalytics).forEach(row => {
            const data = JSON.parse(row.analytics_data);
            
            switch (row.analytics_type) {
                case 'peak_hours':
                    report.peakListeningHours = data;
                    break;
                case 'top_genres':
                    report.topGenres = data;
                    break;
                case 'trend':
                    if (row.analytics_period === 'weekly') {
                        report.listeningTrend.weekly = data;
                    } else if (row.analytics_period === 'monthly') {
                        report.listeningTrend.monthly = data;
                    }
                    break;
                case 'distribution':
                    report.genreDistribution = data;
                    break;
            }
            
            if (!report.lastUpdated || row.computed_at > report.lastUpdated) {
                report.lastUpdated = row.computed_at;
            }
        });
        
        // Get listening history summary
        const [summaryRows] = await connection.execute(
            `SELECT 
                COUNT(*) as total_plays,
                COUNT(DISTINCT track_name) as unique_tracks,
                COUNT(DISTINCT artist_name) as unique_artists,
                MIN(played_at) as first_play,
                MAX(played_at) as last_play
             FROM listening_history
             WHERE user_id = ?`,
            [userId]
        );
        
        if (summaryRows.length > 0) {
            report.summary = {
                totalPlays: summaryRows[0].total_plays,
                uniqueTracks: summaryRows[0].unique_tracks,
                uniqueArtists: summaryRows[0].unique_artists,
                firstPlay: summaryRows[0].first_play,
                lastPlay: summaryRows[0].last_play
            };
        }
        
        return {
            statusCode: 200,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify(report)
        };
        
    } catch (error) {
        console.error('Error generating report:', error);
        return {
            statusCode: 500,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
                error: 'Failed to generate analytics report',
                message: error.message
            })
        };
    } finally {
        if (connection) {
            await closeDbConnection(connection);
        }
    }
};
