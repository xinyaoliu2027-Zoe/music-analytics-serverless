# Smart Music Recommendation & Analytics Platform — Project Description

**Author:** Xinyao Liu

## 1. Architecture Overview

This serverless application runs on AWS. A static HTML client sends HTTPS requests to **Amazon API Gateway**, which routes them to **AWS Lambda** functions (Node.js 18.x). All functions share a **Lambda Layer** for database and Spotify API helpers. Data is persisted in **Amazon RDS** (MySQL 8.0), uploaded CSV files are stored in **Amazon S3**, and sentiment detection uses **Amazon Comprehend**. The entire infrastructure is defined in a single SAM `template.yaml`.

```
                         ┌─────────────────┐
                         │   Client (HTML)  │
                         └────────┬────────┘
                                  │ HTTPS
                         ┌────────▼────────┐
                         │  API Gateway     │
                         │  (REST, /prod)   │
                         └──┬────┬────┬──┬─┘
                   ┌────────┘    │    │  └────────┐
                   ▼             ▼    ▼           ▼
             ┌──────────┐ ┌──────────┐ ┌───────────┐ ┌──────────┐
             │Recommend.│ │Analytics │ │ Sentiment │ │  Users   │
             │ Lambda   │ │Lambda x3 │ │  Lambda   │ │ Lambda   │
             └────┬─────┘ └───┬──────┘ └─────┬─────┘ └────┬─────┘
                  │           │              │             │
        ┌─────────┤     ┌─────┤        ┌─────┘             │
        ▼         ▼     ▼     ▼        ▼                   ▼
   ┌─────────┐ ┌─────────────────┐ ┌───────────┐  ┌──────────────┐
   │ Spotify │ │   Amazon RDS    │ │Comprehend │  │  Amazon RDS  │
   │  API    │ │  MySQL 8.0      │ │  (NLP)    │  │              │
   └─────────┘ └────────┬────────┘ └───────────┘  └──────────────┘
                         │
                    ┌────▼────┐
                    │Amazon S3│
                    │  (CSV)  │
                    └─────────┘
```

## 2. API Reference

Base URL: `https://<api-id>.execute-api.us-east-2.amazonaws.com/prod`

| Method | Endpoint | Parameters | Success | Errors | Description |
|--------|----------|-----------|---------|--------|-------------|
| `POST` | `/users` | Body: `{username, email, preferences[]}` | `201` — `{userId, username}` | `400` missing fields, `409` dup | Create user |
| `GET` | `/recommendations` | Query: `userId` (required), `genres`, `limit` | `200` — `{recommendations[{trackId, name, artist, score, audioFeatures}]}` | `400`, `500` | Personalized recs via Spotify |
| `POST` | `/analytics/upload` | Body: `{userId, fileName}` | `200` — `{jobId, uploadUrl}` (presigned) | `400` | Get S3 presigned upload URL |
| `POST` | `/analytics/process` | Body: `{jobId, userId}` | `200` — processing stats | `500` | Parse CSV from S3, store in RDS |
| `GET` | `/analytics/report` | Query: `userId` | `200` — `{peakHours, topGenres, trend}` | `400`, `404` | Listening analytics report |
| `POST` | `/sentiment/analyze` | Body: `{trackIds[], comments[], userId}` | `200` — `{results[{trackId, sentiment, scores}]}` | `400` | AI sentiment via Comprehend |

All endpoints return JSON with CORS enabled (`Access-Control-Allow-Origin: *`).

## 3. Database Schema (RDS MySQL 8.0)

```
users ──< user_preferences
  │
  ├──< recommendations >── tracks ──< track_genres
  │                          │
  ├──< listening_history ────┘       tracks ──< sentiment_analysis
  ├──< listening_analytics
  └──< upload_jobs
```

| Table | Key Columns | Purpose |
|-------|------------|---------|
| **users** | `user_id` PK, `username` UQ, `email` UQ, `created_at` | User accounts |
| **user_preferences** | `user_id` FK, `preference_type`, `preference_value`, `weight` | Genre/artist preferences |
| **tracks** | `track_id` PK, `name`, `artist`, `album`, `popularity`, `tempo`, `valence`, `energy`, `danceability` + 5 audio features | Spotify track data |
| **track_genres** | `(track_id, genre)` composite PK | Track–genre mapping |
| **recommendations** | `user_id` FK, `track_id` FK, `score`, `rank_position` | Stored recommendations |
| **listening_history** | `user_id` FK, `track_name`, `artist_name`, `played_at`, `upload_batch_id` | CSV listening data |
| **listening_analytics** | `user_id` FK, `analytics_type`, `analytics_data` (JSON) | Computed stats |
| **sentiment_analysis** | `track_id` FK, `review_text`, `sentiment`, `positive/negative/neutral/mixed_score` | Comprehend results |
| **upload_jobs** | `user_id` FK, `s3_key`, `status`, `records_processed` | CSV job tracking |

9 tables total. Full DDL in `database/schema.sql`.