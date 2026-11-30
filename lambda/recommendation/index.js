/**
 * Operation 1: Personalized Music Recommendation via Spotify API
 * 
 * This Lambda function performs non-trivial server-side operations:
 * 1. Authenticates with Spotify API
 * 2. Fetches candidate tracks based on user preferences
 * 3. Retrieves audio features for each track
 * 4. Applies a personalized scoring algorithm using stored user preferences
 * 5. Ranks and filters recommendations
 * 6. Returns top personalized recommendations
 */

const axios = require('axios');
const mysql = require('mysql2/promise');
// Support both Lambda Layer and local development
const { getDbConnection, closeDbConnection } = require('/opt/nodejs/shared/database');
const { getSpotifyToken, searchTracks, getTrackAudioFeatures } = require('/opt/nodejs/shared/spotify');

/**
 * Main Lambda handler
 */
exports.handler = async (event) => {
    console.log('Recommendation request received:', JSON.stringify(event));
    
    let connection;
    
    try {
        // Parse query parameters
        const userId = event.queryStringParameters?.userId;
        const genres = event.queryStringParameters?.genres?.split(',') || [];
        const artists = event.queryStringParameters?.artists?.split(',') || [];
        const limit = parseInt(event.queryStringParameters?.limit || '20');
        
        if (!userId) {
            return {
                statusCode: 400,
                headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({ error: 'userId is required' })
            };
        }
        
        // Connect to database
        connection = await getDbConnection();
        
        // Step 1: Get user preferences from RDS
        console.log('Fetching user preferences...');
        const userPreferences = await getUserPreferences(connection, userId);
        console.log(`Found ${userPreferences.length} user preferences`);
        
        // Step 2: Get Spotify access token
        console.log('Authenticating with Spotify...');
        const spotifyToken = await getSpotifyToken();
        
        // Step 3: Fetch candidate tracks from Spotify API
        console.log('Fetching candidate tracks from Spotify...');
        const candidateTracks = await fetchCandidateTracks(
            spotifyToken,
            genres,
            artists,
            userPreferences,
            limit * 2 // Fetch more candidates for better filtering
        );
        console.log(`Retrieved ${candidateTracks.length} candidate tracks`);
        
        // Step 4: Get audio features for all tracks
        console.log('Fetching audio features...');
        const tracksWithFeatures = await enrichTracksWithAudioFeatures(
            spotifyToken,
            candidateTracks
        );
        
        // Step 5: Apply personalized scoring algorithm
        console.log('Computing personalized scores...');
        const scoredTracks = tracksWithFeatures.map(track => ({
            ...track,
            score: computePersonalizedScore(track, userPreferences)
        }));
        
        // Step 6: Rank and filter top recommendations
        const recommendations = scoredTracks
            .sort((a, b) => b.score - a.score)
            .slice(0, limit)
            .map((track, index) => ({
                trackId: track.id,
                name: track.name,
                artist: track.artists[0].name,
                album: track.album.name,
                score: track.score,
                rank: index + 1,
                audioFeatures: {
                    tempo: track.tempo,
                    valence: track.valence,
                    energy: track.energy,
                    danceability: track.danceability
                },
                spotifyUrl: track.external_urls.spotify,
                previewUrl: track.preview_url
            }));
        
        // Step 7: Save recommendations to database
        console.log('Saving recommendations to database...');
        await saveRecommendations(connection, userId, recommendations);
        
        // Step 8: Store new track metadata
        await storeTrackMetadata(connection, tracksWithFeatures.slice(0, limit));
        
        return {
            statusCode: 200,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
                userId,
                recommendations,
                totalCandidates: candidateTracks.length,
                timestamp: new Date().toISOString()
            })
        };
        
    } catch (error) {
        console.error('Error in recommendation handler:', error);
        return {
            statusCode: 500,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
            },
            body: JSON.stringify({
                error: 'Failed to generate recommendations',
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
 * Fetch user preferences from database
 */
async function getUserPreferences(connection, userId) {
    const [rows] = await connection.execute(
        'CALL GetUserPreferences(?)',
        [userId]
    );
    return rows[0] || [];
}

/**
 * Fetch candidate tracks from Spotify API
 * This is a non-trivial operation that orchestrates multiple API calls
 */
async function fetchCandidateTracks(token, genres, artists, userPreferences, limit) {
    const allTracks = [];
    
    // Build search queries based on user input and preferences
    const searchQueries = [];
    
    // Add genre-based searches
    const preferredGenres = genres.length > 0 
        ? genres 
        : userPreferences
            .filter(p => p.preference_type === 'genre')
            .sort((a, b) => b.weight - a.weight)
            .slice(0, 3)
            .map(p => p.preference_value);
    
    for (const genre of preferredGenres) {
        searchQueries.push({ type: 'genre', value: genre });
    }
    
    // Add artist-based searches
    const preferredArtists = artists.length > 0
        ? artists
        : userPreferences
            .filter(p => p.preference_type === 'artist')
            .slice(0, 3)
            .map(p => p.preference_value);
    
    for (const artist of preferredArtists) {
        searchQueries.push({ type: 'artist', value: artist });
    }
    
    // If no queries, use popular tracks
    if (searchQueries.length === 0) {
        searchQueries.push({ type: 'genre', value: 'pop' });
    }
    
    // Execute searches
    for (const query of searchQueries) {
        try {
            const results = await searchTracks(
                token,
                query.value,
                query.type,
                Math.ceil(limit / searchQueries.length)
            );
            allTracks.push(...results);
        } catch (error) {
            console.error(`Error searching for ${query.type} ${query.value}:`, error.message);
        }
    }
    
    // Deduplicate tracks by ID
    const uniqueTracks = Array.from(
        new Map(allTracks.map(track => [track.id, track])).values()
    );
    
    return uniqueTracks.slice(0, limit);
}

/**
 * Enrich tracks with audio features from Spotify API
 */
async function enrichTracksWithAudioFeatures(token, tracks) {
    const trackIds = tracks.map(t => t.id);
    
    try {
        const audioFeatures = await getTrackAudioFeatures(token, trackIds);
        
        return tracks.map(track => {
            const features = audioFeatures.find(f => f && f.id === track.id);
            return {
                ...track,
                tempo: features?.tempo || 0,
                valence: features?.valence || 0.5,
                energy: features?.energy || 0.5,
                danceability: features?.danceability || 0.5,
                acousticness: features?.acousticness || 0.5,
                instrumentalness: features?.instrumentalness || 0.5,
                liveness: features?.liveness || 0.5,
                speechiness: features?.speechiness || 0.5,
                loudness: features?.loudness || -10
            };
        });
    } catch (error) {
        console.error('Error fetching audio features:', error.message);
        return tracks;
    }
}

/**
 * Compute personalized score for a track
 * This is the core non-trivial algorithm that personalizes recommendations
 */
function computePersonalizedScore(track, userPreferences) {
    let score = 0;
    let totalWeight = 0;
    
    // Base score from Spotify popularity (normalized to 0-1)
    score += (track.popularity / 100) * 0.2; // 20% weight to popularity
    totalWeight += 0.2;
    
    // Score based on audio feature preferences
    const audioFeaturePrefs = userPreferences.filter(p => p.preference_type === 'audio_feature');
    
    for (const pref of audioFeaturePrefs) {
        const weight = pref.weight;
        let featureScore = 0;
        
        switch (pref.preference_value) {
            case 'high_energy':
                featureScore = track.energy;
                break;
            case 'high_danceability':
                featureScore = track.danceability;
                break;
            case 'high_valence':
                featureScore = track.valence;
                break;
            case 'high_acousticness':
                featureScore = track.acousticness;
                break;
            case 'low_energy':
                featureScore = 1 - track.energy;
                break;
            case 'instrumental':
                featureScore = track.instrumentalness;
                break;
            default:
                featureScore = 0.5;
        }
        
        score += featureScore * weight * 0.3; // 30% weight to audio features
        totalWeight += weight * 0.3;
    }
    
    // Score based on genre preferences
    const genrePrefs = userPreferences.filter(p => p.preference_type === 'genre');
    const trackGenres = track.artists[0]?.genres || [];
    
    for (const pref of genrePrefs) {
        if (trackGenres.some(g => g.toLowerCase().includes(pref.preference_value.toLowerCase()))) {
            score += pref.weight * 0.3; // 30% weight to genre match
            totalWeight += pref.weight * 0.3;
            break; // Only count once per track
        }
    }
    
    // Score based on artist preferences
    const artistPrefs = userPreferences.filter(p => p.preference_type === 'artist');
    const trackArtist = track.artists[0]?.name.toLowerCase() || '';
    
    for (const pref of artistPrefs) {
        if (trackArtist.includes(pref.preference_value.toLowerCase())) {
            score += pref.weight * 0.2; // 20% weight to artist match
            totalWeight += pref.weight * 0.2;
            break;
        }
    }
    
    // Normalize score
    if (totalWeight > 0) {
        score = score / totalWeight;
    }
    
    // Ensure score is between 0 and 1
    return Math.max(0, Math.min(1, score));
}

/**
 * Save recommendations to database
 */
async function saveRecommendations(connection, userId, recommendations) {
    // Delete old recommendations for this user
    await connection.execute(
        'DELETE FROM recommendations WHERE user_id = ? AND generated_at < DATE_SUB(NOW(), INTERVAL 7 DAY)',
        [userId]
    );
    
    // Insert new recommendations
    for (const rec of recommendations) {
        await connection.execute(
            `INSERT INTO recommendations (user_id, track_id, score, rank_position)
             VALUES (?, ?, ?, ?)`,
            [userId, rec.trackId, rec.score, rec.rank]
        );
    }
}

/**
 * Store track metadata in database
 */
async function storeTrackMetadata(connection, tracks) {
    for (const track of tracks) {
        try {
            await connection.execute(
                `INSERT INTO tracks (
                    track_id, name, artist, album, duration_ms, popularity,
                    tempo, valence, energy, danceability, acousticness,
                    instrumentalness, liveness, speechiness, loudness,
                    spotify_url, preview_url
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    popularity = VALUES(popularity),
                    updated_at = CURRENT_TIMESTAMP`,
                [
                    track.id,
                    track.name,
                    track.artists[0]?.name || 'Unknown',
                    track.album?.name || '',
                    track.duration_ms,
                    track.popularity,
                    track.tempo,
                    track.valence,
                    track.energy,
                    track.danceability,
                    track.acousticness,
                    track.instrumentalness,
                    track.liveness,
                    track.speechiness,
                    track.loudness,
                    track.external_urls?.spotify || '',
                    track.preview_url || ''
                ]
            );
            
            // Store genres
            const genres = track.artists[0]?.genres || [];
            for (const genre of genres.slice(0, 3)) { // Limit to 3 genres per track
                await connection.execute(
                    `INSERT IGNORE INTO track_genres (track_id, genre) VALUES (?, ?)`,
                    [track.id, genre]
                );
            }
        } catch (error) {
            console.error(`Error storing track ${track.id}:`, error.message);
        }
    }
}
