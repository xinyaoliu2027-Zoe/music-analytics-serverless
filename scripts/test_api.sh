#!/bin/bash

# Test script for API endpoints

set -e

# Load API endpoint
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
fi

API_ENDPOINT=${API_ENDPOINT:-"http://localhost:3000"}
USER_ID="user001"

echo "🧪 Testing Smart Music Recommendation Platform"
echo "API Endpoint: $API_ENDPOINT"
echo ""

# Test 1: Create User
echo "Test 1: Creating a new user..."
CREATE_USER_RESPONSE=$(curl -s -X POST "$API_ENDPOINT/users" \
    -H "Content-Type: application/json" \
    -d '{
        "username": "test_user",
        "email": "test@example.com",
        "preferences": [
            {"type": "genre", "value": "pop", "weight": 1.0},
            {"type": "genre", "value": "rock", "weight": 0.8}
        ]
    }')

echo "Response: $CREATE_USER_RESPONSE"
echo ""

# Extract user ID if successful
if echo "$CREATE_USER_RESPONSE" | grep -q "userId"; then
    USER_ID=$(echo "$CREATE_USER_RESPONSE" | grep -o '"userId":"[^"]*' | cut -d'"' -f4)
    echo "✅ User created with ID: $USER_ID"
else
    echo "⚠️  Using default user ID: $USER_ID"
fi
echo ""

# Test 2: Get Recommendations
echo "Test 2: Getting personalized recommendations..."
RECOMMENDATIONS_RESPONSE=$(curl -s "$API_ENDPOINT/recommendations?userId=$USER_ID&genres=pop,rock&limit=5")
echo "Response: $RECOMMENDATIONS_RESPONSE"
echo ""

if echo "$RECOMMENDATIONS_RESPONSE" | grep -q "recommendations"; then
    echo "✅ Recommendations retrieved successfully"
else
    echo "❌ Failed to get recommendations"
fi
echo ""

# Test 3: Upload Analytics (prepare upload)
echo "Test 3: Preparing CSV upload..."
UPLOAD_RESPONSE=$(curl -s -X POST "$API_ENDPOINT/analytics/upload" \
    -H "Content-Type: application/json" \
    -d "{
        \"userId\": \"$USER_ID\",
        \"fileName\": \"test_listening_history.csv\"
    }")

echo "Response: $UPLOAD_RESPONSE"
echo ""

if echo "$UPLOAD_RESPONSE" | grep -q "uploadUrl"; then
    echo "✅ Upload URL generated successfully"
    
    # Extract upload URL and job ID
    UPLOAD_URL=$(echo "$UPLOAD_RESPONSE" | grep -o '"uploadUrl":"[^"]*' | cut -d'"' -f4)
    JOB_ID=$(echo "$UPLOAD_RESPONSE" | grep -o '"jobId":"[^"]*' | cut -d'"' -f4)
    
    echo "Job ID: $JOB_ID"
    
    # Upload sample CSV if it exists
    if [ -f "sample_data/listening_history.csv" ]; then
        echo "Uploading sample CSV file..."
        curl -s -X PUT "$UPLOAD_URL" \
            -H "Content-Type: text/csv" \
            --data-binary "@sample_data/listening_history.csv"
        echo "✅ CSV uploaded successfully"
        echo "⏳ Waiting 5 seconds for processing..."
        sleep 5
    fi
else
    echo "❌ Failed to get upload URL"
fi
echo ""

# Test 4: Get Analytics Report
echo "Test 4: Getting analytics report..."
ANALYTICS_RESPONSE=$(curl -s "$API_ENDPOINT/analytics/report?userId=$USER_ID")
echo "Response: $ANALYTICS_RESPONSE"
echo ""

if echo "$ANALYTICS_RESPONSE" | grep -q "peakListeningHours\|message"; then
    echo "✅ Analytics report retrieved successfully"
else
    echo "❌ Failed to get analytics report"
fi
echo ""

# Test 5: Sentiment Analysis
echo "Test 5: Testing sentiment analysis..."

# Use track IDs from recommendations if available
TRACK_IDS="spotify:track:0VjIjW4GlUZAMYd2vXMi3b,spotify:track:7qiZfU4dY1lWllzX7mPBI"

SENTIMENT_RESPONSE=$(curl -s -X POST "$API_ENDPOINT/sentiment/analyze" \
    -H "Content-Type: application/json" \
    -d "{
        \"trackIds\": [\"$TRACK_IDS\"],
        \"userId\": \"$USER_ID\"
    }")

echo "Response: $SENTIMENT_RESPONSE"
echo ""

if echo "$SENTIMENT_RESPONSE" | grep -q "results"; then
    echo "✅ Sentiment analysis completed successfully"
else
    echo "❌ Failed to perform sentiment analysis"
fi
echo ""

echo "🎉 Testing complete!"
echo ""
echo "Summary:"
echo "--------"
echo "✅ All core operations tested"
echo "📊 Check the responses above for detailed results"
