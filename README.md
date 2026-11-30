# Music Recommendation & Listening Analytics — Serverless on AWS

A serverless web service that ranks songs for each user from their stated preferences, turns uploaded listening-history CSVs into listening analytics, and tags tracks with a sentiment score used to re-rank recommendations. Final project for Northwestern's **CS 310 Scalable Software Architectures** (Winter 2026); designed, built, and deployed by me.

## Architecture

```
Web client ──► Amazon API Gateway ──► AWS Lambda (6 functions, Node.js)
                                          │
                     ┌────────────────────┼────────────────────┐
                     ▼                    ▼                    ▼
              Amazon RDS MySQL       Amazon S3          Shared Lambda layer
              (9 tables, stored     (CSV uploads via    (database + music
               procedures, indexes)  pre-signed URLs)    data helpers)
```

All infrastructure (API, functions, layer, S3 bucket, RDS instance, VPC) is defined in one **AWS SAM template** (`template.yaml`) and deployed with `sam deploy`.

## API

| Method | Route | What it does |
|---|---|---|
| POST | `/users` | Create a user with preferences (genres, artists, audio features) |
| GET | `/recommendations?userId=` | Score candidate tracks against the user's preferences and return them ranked |
| POST | `/analytics/upload` | Return a pre-signed S3 URL (5-minute expiry) for uploading a listening-history CSV, and create an upload job |
| POST | `/analytics/process` | Parse the CSV from S3 and compute peak listening hours, top genres, weekly/monthly trends, and genre distribution; save to RDS |
| GET | `/analytics/report?userId=` | Return the computed analytics for a date range |
| POST | `/sentiment/analyze` | Score review text with Amazon Comprehend (positive / negative / neutral / mixed) and re-rank the user's recommendations |

## How recommendations are scored

Each candidate track gets a weighted score: 20% popularity, 30% match to the user's audio-feature preferences (energy, danceability, valence, acousticness), 30% genre match, plus artist match. Results are saved so later sentiment scores can re-rank them.

## Current limitations (honest notes)

- **Music data is a built-in sample of 10 tracks**, not the live Spotify API. Spotify closed its audio-features endpoint to new apps in late 2024, so the project uses a local track list with the same fields.
- Review text for each track is generated from its metadata unless the client sends real comments (`comments` in the request).

Sentiment is scored with **Amazon Comprehend** (`DetectSentiment`). Set `SENTIMENT_MODE=keyword` to use an offline keyword scorer with the same response shape for local testing.

## Deploy

Requires the AWS CLI and AWS SAM CLI.

```bash
cp .env.example .env          # set DB_PASSWORD (never commit .env)
sam build
sam deploy --guided           # or ./deploy.sh
mysql -h <rds-endpoint> -u admin -p < database/schema.sql
API_ENDPOINT=<api-url> ./scripts/test_api.sh
```

Unit tests (no AWS needed):

```bash
node --test tests/sentiment.test.js
```

Delete the stack when you are done (`sam delete`), since the RDS instance is billed while it runs.

## Tech

Node.js · AWS Lambda, API Gateway, S3, RDS MySQL, Comprehend, SAM (CloudFormation) · SQL (stored procedures, composite indexes) · HTML/JavaScript client

---
Author: Xinyao Liu · MS in Information Technology, Northwestern University
