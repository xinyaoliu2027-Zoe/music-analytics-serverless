-- Smart Music Recommendation & Analytics Platform
-- Database Schema for MySQL 8.0

-- Create database (if needed)
CREATE DATABASE IF NOT EXISTS music_platform CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE music_platform;

-- =============================================
-- Table: users
-- Stores user profile and preference data
-- =============================================
CREATE TABLE IF NOT EXISTS users (
    user_id VARCHAR(50) PRIMARY KEY,
    username VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_username (username),
    INDEX idx_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: user_preferences
-- Stores user music preferences for personalization
-- =============================================
CREATE TABLE IF NOT EXISTS user_preferences (
    preference_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    preference_type VARCHAR(50) NOT NULL, -- 'genre', 'artist', 'audio_feature'
    preference_value VARCHAR(255) NOT NULL,
    weight DECIMAL(3,2) DEFAULT 1.0, -- Weight for scoring algorithm (0.0 - 1.0)
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_user_pref (user_id, preference_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: tracks
-- Stores music track metadata from Spotify
-- =============================================
CREATE TABLE IF NOT EXISTS tracks (
    track_id VARCHAR(100) PRIMARY KEY, -- Spotify track ID
    name VARCHAR(500) NOT NULL,
    artist VARCHAR(500) NOT NULL,
    album VARCHAR(500),
    duration_ms INT,
    popularity INT,
    preview_url TEXT,
    spotify_url TEXT,
    -- Audio features from Spotify API
    tempo DECIMAL(6,2),
    valence DECIMAL(4,3), -- 0.0 to 1.0
    energy DECIMAL(4,3),
    danceability DECIMAL(4,3),
    acousticness DECIMAL(4,3),
    instrumentalness DECIMAL(4,3),
    liveness DECIMAL(4,3),
    speechiness DECIMAL(4,3),
    loudness DECIMAL(6,3),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_artist (artist(255)),
    INDEX idx_popularity (popularity)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: track_genres
-- Many-to-many relationship between tracks and genres
-- =============================================
CREATE TABLE IF NOT EXISTS track_genres (
    track_id VARCHAR(100) NOT NULL,
    genre VARCHAR(100) NOT NULL,
    PRIMARY KEY (track_id, genre),
    FOREIGN KEY (track_id) REFERENCES tracks(track_id) ON DELETE CASCADE,
    INDEX idx_genre (genre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: sentiment_analysis
-- Stores AI-powered sentiment analysis results
-- =============================================
CREATE TABLE IF NOT EXISTS sentiment_analysis (
    analysis_id INT AUTO_INCREMENT PRIMARY KEY,
    track_id VARCHAR(100) NOT NULL,
    review_text TEXT, -- The text that was analyzed
    sentiment VARCHAR(20) NOT NULL, -- POSITIVE, NEGATIVE, NEUTRAL, MIXED
    positive_score DECIMAL(5,4), -- Confidence scores from Comprehend
    negative_score DECIMAL(5,4),
    neutral_score DECIMAL(5,4),
    mixed_score DECIMAL(5,4),
    analyzed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (track_id) REFERENCES tracks(track_id) ON DELETE CASCADE,
    INDEX idx_track_sentiment (track_id),
    INDEX idx_sentiment (sentiment)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: recommendations
-- Stores generated recommendations for users
-- =============================================
CREATE TABLE IF NOT EXISTS recommendations (
    recommendation_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    track_id VARCHAR(100) NOT NULL,
    score DECIMAL(5,4) NOT NULL, -- Computed recommendation score
    rank_position INT, -- Position in recommendation list
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (track_id) REFERENCES tracks(track_id) ON DELETE CASCADE,
    INDEX idx_user_recommendations (user_id, generated_at DESC),
    INDEX idx_score (score DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: listening_history
-- Stores user listening history from uploaded CSV
-- =============================================
CREATE TABLE IF NOT EXISTS listening_history (
    history_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    track_id VARCHAR(100),
    track_name VARCHAR(500) NOT NULL,
    artist_name VARCHAR(500) NOT NULL,
    played_at TIMESTAMP NOT NULL,
    duration_ms INT,
    upload_batch_id VARCHAR(100), -- Groups records from same CSV upload
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (track_id) REFERENCES tracks(track_id) ON DELETE SET NULL,
    INDEX idx_user_history (user_id, played_at DESC),
    INDEX idx_upload_batch (upload_batch_id),
    INDEX idx_played_at (played_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: listening_analytics
-- Stores computed analytics from listening history
-- =============================================
CREATE TABLE IF NOT EXISTS listening_analytics (
    analytics_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    analytics_type VARCHAR(50) NOT NULL, -- 'peak_hours', 'top_genres', 'trend', 'distribution'
    analytics_period VARCHAR(50), -- 'weekly', 'monthly', 'all_time'
    analytics_data JSON NOT NULL, -- Flexible storage for different analytics types
    computed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_user_analytics (user_id, analytics_type),
    INDEX idx_computed_at (computed_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Table: upload_jobs
-- Tracks CSV upload processing jobs
-- =============================================
CREATE TABLE IF NOT EXISTS upload_jobs (
    job_id VARCHAR(100) PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    file_name VARCHAR(500) NOT NULL,
    s3_key VARCHAR(1000) NOT NULL,
    status VARCHAR(50) NOT NULL, -- 'pending', 'processing', 'completed', 'failed'
    records_processed INT DEFAULT 0,
    error_message TEXT,
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP NULL,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_user_jobs (user_id, started_at DESC),
    INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================
-- Insert Sample Data for Testing
-- =============================================

-- Sample users
INSERT INTO users (user_id, username, email) VALUES
('user001', 'alice_music', 'alice@example.com'),
('user002', 'bob_listener', 'bob@example.com'),
('user003', 'charlie_fan', 'charlie@example.com')
ON DUPLICATE KEY UPDATE username=VALUES(username);

-- Sample user preferences
INSERT INTO user_preferences (user_id, preference_type, preference_value, weight) VALUES
('user001', 'genre', 'pop', 1.0),
('user001', 'genre', 'electronic', 0.8),
('user001', 'audio_feature', 'high_energy', 0.9),
('user002', 'genre', 'rock', 1.0),
('user002', 'genre', 'alternative', 0.7),
('user003', 'genre', 'jazz', 1.0),
('user003', 'audio_feature', 'high_acousticness', 0.85)
ON DUPLICATE KEY UPDATE weight=VALUES(weight);

-- Sample tracks (Spotify format)
INSERT INTO tracks (track_id, name, artist, album, duration_ms, popularity, tempo, valence, energy, danceability) VALUES
('spotify:track:001', 'Blinding Lights', 'The Weeknd', 'After Hours', 200000, 95, 171.0, 0.750, 0.800, 0.850),
('spotify:track:002', 'Shape of You', 'Ed Sheeran', 'Divide', 233000, 93, 96.0, 0.650, 0.650, 0.825),
('spotify:track:003', 'Bohemian Rhapsody', 'Queen', 'A Night at the Opera', 354000, 90, 72.0, 0.550, 0.600, 0.450)
ON DUPLICATE KEY UPDATE popularity=VALUES(popularity);

-- Sample track genres
INSERT INTO track_genres (track_id, genre) VALUES
('spotify:track:001', 'pop'),
('spotify:track:001', 'electronic'),
('spotify:track:002', 'pop'),
('spotify:track:003', 'rock'),
('spotify:track:003', 'classic rock')
ON DUPLICATE KEY UPDATE genre=VALUES(genre);

-- =============================================
-- Stored Procedures
-- =============================================

-- Procedure to get user's personalized preferences
DELIMITER //
CREATE PROCEDURE IF NOT EXISTS GetUserPreferences(IN p_user_id VARCHAR(50))
BEGIN
    SELECT 
        preference_type,
        preference_value,
        weight
    FROM user_preferences
    WHERE user_id = p_user_id
    ORDER BY weight DESC;
END //
DELIMITER ;

-- Procedure to save recommendation results
DELIMITER //
CREATE PROCEDURE IF NOT EXISTS SaveRecommendations(
    IN p_user_id VARCHAR(50),
    IN p_recommendations JSON
)
BEGIN
    DECLARE i INT DEFAULT 0;
    DECLARE arr_length INT;
    
    -- Delete old recommendations for this user (keep last 30 days)
    DELETE FROM recommendations 
    WHERE user_id = p_user_id 
    AND generated_at < DATE_SUB(NOW(), INTERVAL 30 DAY);
    
    -- Insert new recommendations
    SET arr_length = JSON_LENGTH(p_recommendations);
    
    WHILE i < arr_length DO
        INSERT INTO recommendations (user_id, track_id, score, rank_position)
        VALUES (
            p_user_id,
            JSON_UNQUOTE(JSON_EXTRACT(p_recommendations, CONCAT('$[', i, '].trackId'))),
            JSON_EXTRACT(p_recommendations, CONCAT('$[', i, '].score')),
            i + 1
        );
        SET i = i + 1;
    END WHILE;
END //
DELIMITER ;

-- Procedure to compute peak listening hours
DELIMITER //
CREATE PROCEDURE IF NOT EXISTS ComputePeakHours(IN p_user_id VARCHAR(50))
BEGIN
    SELECT 
        HOUR(played_at) as hour,
        COUNT(*) as play_count
    FROM listening_history
    WHERE user_id = p_user_id
    GROUP BY HOUR(played_at)
    ORDER BY play_count DESC
    LIMIT 10;
END //
DELIMITER ;

-- =============================================
-- Views for Analytics
-- =============================================

-- View: User listening summary
CREATE OR REPLACE VIEW user_listening_summary AS
SELECT 
    u.user_id,
    u.username,
    COUNT(lh.history_id) as total_plays,
    COUNT(DISTINCT lh.track_id) as unique_tracks,
    COUNT(DISTINCT lh.artist_name) as unique_artists,
    MIN(lh.played_at) as first_play,
    MAX(lh.played_at) as last_play
FROM users u
LEFT JOIN listening_history lh ON u.user_id = lh.user_id
GROUP BY u.user_id, u.username;

-- View: Track sentiment summary
CREATE OR REPLACE VIEW track_sentiment_summary AS
SELECT 
    t.track_id,
    t.name,
    t.artist,
    sa.sentiment,
    sa.positive_score,
    sa.negative_score,
    sa.neutral_score,
    sa.analyzed_at
FROM tracks t
INNER JOIN sentiment_analysis sa ON t.track_id = sa.track_id
WHERE sa.analyzed_at = (
    SELECT MAX(analyzed_at) 
    FROM sentiment_analysis 
    WHERE track_id = t.track_id
);

-- =============================================
-- Indexes for Performance
-- =============================================

-- Composite index for recommendation queries
CREATE INDEX idx_recommendations_composite ON recommendations(user_id, score DESC, generated_at DESC);

-- Full-text search on track names and artists
CREATE FULLTEXT INDEX idx_track_search ON tracks(name, artist);

-- Index for time-based analytics
CREATE INDEX idx_listening_time ON listening_history(user_id, played_at, artist_name(100));

-- =============================================
-- Database Complete
-- =============================================

SELECT 'Database schema created successfully!' as Status;
