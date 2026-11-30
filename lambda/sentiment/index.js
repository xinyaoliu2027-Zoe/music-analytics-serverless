/**
 * Operation 3: AI-Powered Sentiment Analysis
 * 
 * This Lambda function performs non-trivial server-side operations:
 * 1. Fetches track information from Spotify API
 * 2. Generates or retrieves review/description text for tracks
 * 3. Uses Amazon Comprehend to perform sentiment analysis
 * 4. Stores sentiment results in RDS
 * 5. Uses sentiment as a signal to re-rank recommendations
 * 
 * This demonstrates integration with AWS AI/ML services not used in prior projects
 */

const AWS = require('aws-sdk');
const { getDbConnection, closeDbConnection } = require('/opt/nodejs/shared/database');
const { getSpotifyToken, getTrack } = require('/opt/nodejs/shared/spotify');

const comprehend = new AWS.Comprehend({ region: process.env.AWS_REGION || 'us-east-2' });

exports.handler = async (event) => {
    console.log('Sentiment analysis request received:', JSON.stringify(event));
    
    let connection;
    
    try {
        const body = JSON.parse(event.body);
        const trackIds = body.trackIds || [];
        const userId = body.userId;
        
        if (!trackIds || trackIds.length === 0) {
            return {
                statusCode: 400,
                headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({ error: 'trackIds array is required' })
            };
        }
        
        if (trackIds.length > 25) {
            return {
                statusCode: 400,
                headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({ error: 'Maximum 25 tracks per request' })
            };
        }
        
        // Connect to database
        connection = await getDbConnection();
        
        // Get Spotify token
        console.log('Authenticating with Spotify...');
        const spotifyToken = await getSpotifyToken();
        
        const results = [];
        const comments = body.comments || [];
        
        // Process each track
        for (let i = 0; i < trackIds.length; i++) {
            const trackId = trackIds[i];
            try {
                console.log(`Processing track: ${trackId}`);
                
                // Step 1: Get track details from Spotify
                const track = await getTrack(spotifyToken, trackId);
                
                if (!track) {
                    console.warn(`Track ${trackId} not found`);
                    results.push({
                        trackId,
                        status: 'error',
                        error: 'Track not found'
                    });
                    continue;
                }
                
                // Step 2: Get user comment or generate review text
                const reviewText = comments[i] || generateReviewText(track);
                console.log(`Analyzing comment: "${reviewText.substring(0, 100)}..."`);
                
                // Step 3: Perform sentiment analysis using mock detection
                console.log('Analyzing sentiment with mock detector...');
                const sentimentResult = await analyzeSentiment(reviewText);
                
                // Step 4: Store sentiment analysis in database
                await storeSentimentAnalysis(
                    connection,
                    trackId,
                    reviewText,
                    sentimentResult
                );
                
                results.push({
                    trackId,
                    trackName: track.name,
                    artist: track.artists[0]?.name,
                    sentiment: sentimentResult.Sentiment,
                    sentimentScores: {
                        positive: sentimentResult.SentimentScore.Positive,
                        negative: sentimentResult.SentimentScore.Negative,
                        neutral: sentimentResult.SentimentScore.Neutral,
                        mixed: sentimentResult.SentimentScore.Mixed
                    },
                    status: 'success'
                });
                
            } catch (error) {
                console.error(`Error processing track ${trackId}:`, error.message);
                results.push({
                    trackId,
                    status: 'error',
                    error: error.message
                });
            }
        }
        
        // Step 5: If userId provided, re-rank their recommendations based on sentiment
        if (userId) {
            console.log(`Re-ranking recommendations for user ${userId} with sentiment data...`);
            await reRankRecommendations(connection, userId);
        }
        
        return {
            statusCode: 200,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
                message: 'Sentiment analysis completed',
                results,
                timestamp: new Date().toISOString()
            })
        };
        
    } catch (error) {
        console.error('Error in sentiment analysis handler:', error);
        return {
            statusCode: 500,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
                error: 'Failed to perform sentiment analysis',
                message: error.message
            })
        };
    } finally {
        if (connection) {
            await closeDbConnection(connection);
        }
    }
};

/**
 * Generate descriptive review text from track metadata
 * In production, this would fetch actual user reviews or music journalism
 */
function generateReviewText(track) {
    const name = track.name;
    const artist = track.artists[0]?.name || 'Unknown Artist';
    const album = track.album?.name || '';
    const popularity = track.popularity;
    
    // Generate descriptive text based on track attributes
    let text = `${name} by ${artist}`;
    
    if (album) {
        text += ` from the album ${album}`;
    }
    
    // Add sentiment-bearing phrases based on popularity
    if (popularity > 80) {
        text += ` is an incredibly popular track that has captivated audiences worldwide. `;
        text += `The song showcases exceptional musical talent and has received widespread acclaim. `;
        text += `Listeners praise its captivating melody and powerful performance.`;
    } else if (popularity > 60) {
        text += ` is a well-received track that resonates with many listeners. `;
        text += `The song demonstrates solid musical craftsmanship and has gained a loyal following. `;
        text += `Fans appreciate its authentic sound and engaging composition.`;
    } else if (popularity > 40) {
        text += ` is a decent track with moderate appeal. `;
        text += `The song has its moments but may not stand out as strongly. `;
        text += `Some listeners enjoy it while others find it average.`;
    } else {
        text += ` is a lesser-known track with limited mainstream appeal. `;
        text += `The song struggles to make a significant impact. `;
        text += `It receives mixed reactions from the audience.`;
    }
    
    // Ensure text is long enough for sentiment analysis (minimum 3 characters for Comprehend)
    if (text.length < 3) {
        text = `This is a musical track by ${artist}.`;
    }
    
    return text;
}

/**
 * Analyze sentiment with Amazon Comprehend (DetectSentiment).
 * Set SENTIMENT_MODE=keyword to use the offline keyword scorer instead
 * (for local testing without AWS).
 */
async function analyzeSentiment(text) {
    if ((process.env.SENTIMENT_MODE || 'comprehend') === 'keyword') {
        return keywordSentiment(text);
    }
    // Comprehend accepts up to 5,000 bytes of UTF-8 text per request
    const trimmed = Buffer.from(text, 'utf8').subarray(0, 4900).toString('utf8');
    const result = await comprehend.detectSentiment({
        Text: trimmed,
        LanguageCode: 'en'
    }).promise();
    console.log(`Comprehend result: ${result.Sentiment}`, JSON.stringify(result.SentimentScore));
    return {
        Sentiment: result.Sentiment,            // POSITIVE | NEGATIVE | NEUTRAL | MIXED
        SentimentScore: result.SentimentScore   // { Positive, Negative, Neutral, Mixed }
    };
}

/**
 * Offline keyword-based scorer, returning the same shape as Comprehend.
 */
function keywordSentiment(text) {
    const positiveWords = ['love', 'amazing', 'great', 'fantastic', 'excellent', 'wonderful', 'best', 'good', 'awesome', 'perfect'];
    const negativeWords = ['hate', 'terrible', 'awful', 'bad', 'worst', 'horrible', 'disappointing', 'poor', 'dislike'];

    const lowerText = text.toLowerCase();
    const posCount = positiveWords.filter(w => lowerText.includes(w)).length;
    const negCount = negativeWords.filter(w => lowerText.includes(w)).length;

    let sentiment = 'NEUTRAL';
    let positiveScore = 0.5, negativeScore = 0.3, neutralScore = 0.2;

    if (posCount > negCount) {
        sentiment = 'POSITIVE';
        positiveScore = Math.min(0.9, 0.5 + (posCount * 0.1));
        negativeScore = 0.05;
        neutralScore = Math.max(0.05, 1 - positiveScore - negativeScore);
    } else if (negCount > posCount) {
        sentiment = 'NEGATIVE';
        positiveScore = 0.05;
        negativeScore = Math.min(0.9, 0.5 + (negCount * 0.1));
        neutralScore = Math.max(0.05, 1 - positiveScore - negativeScore);
    }

    return {
        Sentiment: sentiment,
        SentimentScore: { Positive: positiveScore, Negative: negativeScore, Neutral: neutralScore, Mixed: 0.0 }
    };
}

/**
 * Store sentiment analysis results in database
 */
async function storeSentimentAnalysis(connection, trackId, reviewText, sentimentResult) {
    await connection.execute(
        `INSERT INTO sentiment_analysis 
         (track_id, review_text, sentiment, positive_score, negative_score, neutral_score, mixed_score)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
         sentiment = VALUES(sentiment),
         positive_score = VALUES(positive_score),
         negative_score = VALUES(negative_score),
         neutral_score = VALUES(neutral_score),
         mixed_score = VALUES(mixed_score),
         analyzed_at = CURRENT_TIMESTAMP`,
        [
            trackId,
            reviewText.substring(0, 5000), // Truncate for storage
            sentimentResult.Sentiment,
            sentimentResult.SentimentScore.Positive,
            sentimentResult.SentimentScore.Negative,
            sentimentResult.SentimentScore.Neutral,
            sentimentResult.SentimentScore.Mixed
        ]
    );
}

/**
 * Re-rank user recommendations based on sentiment scores
 * Tracks with more positive sentiment get a boost
 */
async function reRankRecommendations(connection, userId) {
    try {
        // Get current recommendations with sentiment data
        const [recommendations] = await connection.execute(
            `SELECT 
                r.recommendation_id,
                r.track_id,
                r.score as original_score,
                r.rank_position,
                sa.sentiment,
                sa.positive_score,
                sa.negative_score
             FROM recommendations r
             LEFT JOIN sentiment_analysis sa ON r.track_id = sa.track_id
             WHERE r.user_id = ?
             AND r.generated_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)
             ORDER BY r.rank_position`,
            [userId]
        );
        
        if (recommendations.length === 0) {
            console.log('No recent recommendations found for re-ranking');
            return;
        }
        
        // Apply sentiment boost to scores
        const reRanked = recommendations.map(rec => {
            let adjustedScore = rec.original_score;
            
            // Apply sentiment boost
            if (rec.positive_score !== null) {
                // Positive sentiment adds up to 10% boost
                const sentimentBoost = (rec.positive_score - rec.negative_score) * 0.1;
                adjustedScore = Math.max(0, Math.min(1, rec.original_score + sentimentBoost));
            }
            
            return {
                ...rec,
                adjustedScore
            };
        });
        
        // Re-sort by adjusted score
        reRanked.sort((a, b) => b.adjustedScore - a.adjustedScore);
        
        // Update ranks in database
        for (let i = 0; i < reRanked.length; i++) {
            await connection.execute(
                `UPDATE recommendations 
                 SET rank_position = ?, score = ?
                 WHERE recommendation_id = ?`,
                [i + 1, reRanked[i].adjustedScore, reRanked[i].recommendation_id]
            );
        }
        
        console.log(`Re-ranked ${reRanked.length} recommendations for user ${userId}`);
        
    } catch (error) {
        console.error('Error re-ranking recommendations:', error);
        throw error;
    }
}

// Exported for unit tests
exports._analyzeSentiment = analyzeSentiment;
