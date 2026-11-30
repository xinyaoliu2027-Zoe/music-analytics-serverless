/**
 * Shared utilities for Spotify Web API integration
 * Modified to use mock data instead of real Spotify API (no subscription required)
 */

const axios = require('axios');

const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';
const SPOTIFY_AUTH_URL = 'https://accounts.spotify.com/api/token';

// Mock music database - no Spotify API subscription needed!
const MOCK_TRACKS = [
    {
        id: 'track_001',
        name: 'Blinding Lights',
        artists: [{ name: 'The Weeknd', genres: ['pop', 'r&b', 'electronic'] }],
        album: { name: 'After Hours' },
        duration_ms: 200040,
        popularity: 95,
        external_urls: { spotify: 'https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b' },
        preview_url: 'https://p.scdn.co/mp3-preview/preview',
        audio_features: { tempo: 171.0, valence: 0.75, energy: 0.80, danceability: 0.85, acousticness: 0.08, instrumentalness: 0.0, liveness: 0.14, speechiness: 0.06, loudness: -5.9 }
    },
    {
        id: 'track_002',
        name: 'Shape of You',
        artists: [{ name: 'Ed Sheeran', genres: ['pop', 'folk-pop'] }],
        album: { name: 'Divide' },
        duration_ms: 233713,
        popularity: 93,
        external_urls: { spotify: 'https://open.spotify.com/track/7qiZfU4dY1lWllzX7mPBI' },
        preview_url: 'https://p.scdn.co/mp3-preview/preview',
        audio_features: { tempo: 96.0, valence: 0.65, energy: 0.65, danceability: 0.825, acousticness: 0.58, instrumentalness: 0.0, liveness: 0.09, speechiness: 0.08, loudness: -3.2 }
    },
    {
        id: 'track_003',
        name: 'Levitating',
        artists: [{ name: 'Dua Lipa', genres: ['pop', 'dance', 'electronic'] }],
        album: { name: 'Future Nostalgia' },
        duration_ms: 203064,
        popularity: 91,
        external_urls: { spotify: 'https://open.spotify.com/track/39LLxExYz6ewLAcYrzQQyP' },
        preview_url: 'https://p.scdn.co/mp3-preview/preview',
        audio_features: { tempo: 103.0, valence: 0.82, energy: 0.82, danceability: 0.70, acousticness: 0.11, instrumentalness: 0.0, liveness: 0.10, speechiness: 0.05, loudness: -3.8 }
    },
    {
        id: 'track_004',
        name: 'Bohemian Rhapsody',
        artists: [{ name: 'Queen', genres: ['rock', 'classic rock'] }],
        album: { name: 'A Night at the Opera' },
        duration_ms: 354320,
        popularity: 90,
        external_urls: { spotify: 'https://open.spotify.com/track/4u7EnebtmKWzUH433cf5Qv' },
        preview_url: 'https://p.scdn.co/mp3-preview/preview',
        audio_features: { tempo: 72.0, valence: 0.55, energy: 0.60, danceability: 0.45, acousticness: 0.18, instrumentalness: 0.0, liveness: 0.23, speechiness: 0.05, loudness: -7.5 }
    },
    {
        id: 'track_005',
        name: 'Starboy',
        artists: [{ name: 'The Weeknd', genres: ['pop', 'r&b', 'electronic'] }],
        album: { name: 'Starboy' },
        duration_ms: 230453,
        popularity: 88,
        external_urls: { spotify: 'https://open.spotify.com/track/7MXVkk9YMctZqd1Srtv4MB' },
        preview_url: 'https://p.scdn.co/mp3-preview/preview',
        audio_features: { tempo: 186.0, valence: 0.48, energy: 0.59, danceability: 0.68, acousticness: 0.14, instrumentalness: 0.0, liveness: 0.14, speechiness: 0.28, loudness: -7.0 }
    },
    {
        id: 'track_006',
        name: 'Don\'t Start Now',
        artists: [{ name: 'Dua Lipa', genres: ['pop', 'dance', 'electronic'] }],
        album: { name: 'Future Nostalgia' },
        duration_ms: 183290,
        popularity: 89,
        external_urls: { spotify: 'https://open.spotify.com/track/3PfIrDoz19wz7qK7tYeu62' },
        preview_url: 'https://p.scdn.co/mp3-preview/preview',
        audio_features: { tempo: 124.0, valence: 0.68, energy: 0.79, danceability: 0.79, acousticness: 0.05, instrumentalness: 0.0, liveness: 0.05, speechiness: 0.04, loudness: -4.5 }
    },
    {
        id: 'track_007',
        name: 'Thinking Out Loud',
        artists: [{ name: 'Ed Sheeran', genres: ['pop', 'folk-pop'] }],
        album: { name: 'x' },
        duration_ms: 281560,
        popularity: 87,
        external_urls: { spotify: 'https://open.spotify.com/track/2lzEz3A3XIZLqzJLSaSq0' },
        preview_url: 'https://p.scdn.co/mp3-preview/preview',
        audio_features: { tempo: 79.0, valence: 0.56, energy: 0.44, danceability: 0.78, acousticness: 0.40, instrumentalness: 0.0, liveness: 0.11, speechiness: 0.03, loudness: -4.9 }
    },
    {
        id: 'track_008',
        name: 'Another One Bites the Dust',
        artists: [{ name: 'Queen', genres: ['rock', 'classic rock', 'funk'] }],
        album: { name: 'The Game' },
        duration_ms: 215533,
        popularity: 86,
        external_urls: { spotify: 'https://open.spotify.com/track/5vdp5UmvTsnMEMESIF2Ym7' },
        preview_url: 'https://p.scdn.co/mp3-preview/preview',
        audio_features: { tempo: 110.0, valence: 0.75, energy: 0.71, danceability: 0.74, acousticness: 0.08, instrumentalness: 0.01, liveness: 0.23, speechiness: 0.12, loudness: -8.2 }
    },
    {
        id: 'track_009',
        name: 'Peaches',
        artists: [{ name: 'Justin Bieber', genres: ['pop', 'r&b'] }],
        album: { name: 'Justice' },
        duration_ms: 198082,
        popularity: 88,
        external_urls: { spotify: 'https://open.spotify.com/track/4iJyoBOLtHqaGxP12qzhQI' },
        preview_url: 'https://p.scdn.co/mp3-preview/preview',
        audio_features: { tempo: 90.0, valence: 0.72, energy: 0.58, danceability: 0.68, acousticness: 0.48, instrumentalness: 0.0, liveness: 0.24, speechiness: 0.05, loudness: -6.5 }
    },
    {
        id: 'track_010',
        name: 'Save Your Tears',
        artists: [{ name: 'The Weeknd', genres: ['pop', 'r&b', 'electronic'] }],
        album: { name: 'After Hours' },
        duration_ms: 215627,
        popularity: 90,
        external_urls: { spotify: 'https://open.spotify.com/track/5QO79kh1waicV47BqGRL3g' },
        preview_url: 'https://p.scdn.co/mp3-preview/preview',
        audio_features: { tempo: 118.0, valence: 0.43, energy: 0.82, danceability: 0.68, acousticness: 0.03, instrumentalness: 0.0, liveness: 0.10, speechiness: 0.04, loudness: -4.8 }
    }
];

/**
 * Get Spotify API access token (mock version - always returns success)
 */
async function getSpotifyToken() {
    // Mock token - no real Spotify API needed
    console.log('Using mock Spotify token (no API subscription required)');
    return 'mock_token_no_spotify_subscription_needed';
}

/**
 * Search for tracks (mock version using local database)
 */
async function searchTracks(token, query, type = 'track', limit = 20) {
    console.log(`Mock search: ${type} = ${query}`);
    
    // Filter tracks based on search criteria
    let results = [];
    
    if (type === 'genre') {
        results = MOCK_TRACKS.filter(track => 
            track.artists[0].genres.some(g => 
                g.toLowerCase().includes(query.toLowerCase())
            )
        );
    } else if (type === 'artist') {
        results = MOCK_TRACKS.filter(track =>
            track.artists[0].name.toLowerCase().includes(query.toLowerCase())
        );
    } else {
        results = MOCK_TRACKS.filter(track =>
            track.name.toLowerCase().includes(query.toLowerCase()) ||
            track.artists[0].name.toLowerCase().includes(query.toLowerCase())
        );
    }
    
    // If no results, return all tracks (better UX for demo)
    if (results.length === 0) {
        results = [...MOCK_TRACKS];
    }
    
    // Shuffle and limit results
    results = results.sort(() => Math.random() - 0.5).slice(0, Math.min(limit, results.length));
    
    return results;
}

/**
 * Get audio features for multiple tracks (mock version)
 */
async function getTrackAudioFeatures(token, trackIds) {
    console.log(`Mock audio features for ${trackIds.length} tracks`);
    
    if (trackIds.length === 0) {
        return [];
    }
    
    // Return audio features from mock data
    return trackIds.map(id => {
        const track = MOCK_TRACKS.find(t => t.id === id);
        if (track && track.audio_features) {
            return {
                id: track.id,
                ...track.audio_features
            };
        }
        // Generate random features if track not found
        return {
            id: id,
            tempo: 90 + Math.random() * 90,
            valence: Math.random(),
            energy: Math.random(),
            danceability: Math.random(),
            acousticness: Math.random(),
            instrumentalness: Math.random() * 0.3,
            liveness: Math.random() * 0.4,
            speechiness: Math.random() * 0.3,
            loudness: -15 + Math.random() * 10
        };
    });
}

/**
 * Get track details by ID (mock version)
 */
async function getTrack(token, trackId) {
    console.log(`Mock get track: ${trackId}`);
    
    const track = MOCK_TRACKS.find(t => t.id === trackId);
    
    if (track) {
        return track;
    }
    
    // Return first track as fallback
    return MOCK_TRACKS[0];
}

/**
 * Get recommendations from Spotify (mock version)
 */
async function getSpotifyRecommendations(token, seedGenres = [], seedArtists = [], seedTracks = [], limit = 20) {
    console.log('Mock recommendations');
    
    // Return random selection from mock tracks
    const shuffled = [...MOCK_TRACKS].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(limit, shuffled.length));
}

module.exports = {
    getSpotifyToken,
    searchTracks,
    getTrackAudioFeatures,
    getTrack,
    getSpotifyRecommendations
};
