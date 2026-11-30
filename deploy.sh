#!/bin/bash

# Deployment script for Smart Music Recommendation Platform

set -e

echo "🚀 Starting deployment..."

# Check if AWS CLI is installed
if ! command -v aws &> /dev/null; then
    echo "❌ AWS CLI is not installed. Please install it first."
    exit 1
fi

# Check if SAM CLI is installed
if ! command -v sam &> /dev/null; then
    echo "❌ AWS SAM CLI is not installed. Please install it first."
    exit 1
fi

# Load environment variables
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
    echo "✅ Loaded environment variables from .env"
else
    echo "⚠️  .env file not found. Using environment variables..."
fi

# Install Lambda dependencies
echo "📦 Installing Lambda dependencies..."

cd lambda/recommendation && npm install && cd ../..
cd lambda/analytics && npm install && cd ../..
cd lambda/sentiment && npm install && cd ../..
cd lambda/users && npm install && cd ../..

echo "✅ Dependencies installed"

# Build SAM application
echo "🔨 Building SAM application..."
sam build

# Deploy
echo "🚀 Deploying to AWS..."
sam deploy \
    --parameter-overrides \
        "DBPassword=${DB_PASSWORD}" \
        "SpotifyClientId=${SPOTIFY_CLIENT_ID}" \
        "SpotifyClientSecret=${SPOTIFY_CLIENT_SECRET}" \
    --capabilities CAPABILITY_IAM

# Get outputs
echo "📊 Getting deployment outputs..."
API_ENDPOINT=$(aws cloudformation describe-stacks \
    --stack-name music-recommendation-platform \
    --query 'Stacks[0].Outputs[?OutputKey==`ApiEndpoint`].OutputValue' \
    --output text)

S3_BUCKET=$(aws cloudformation describe-stacks \
    --stack-name music-recommendation-platform \
    --query 'Stacks[0].Outputs[?OutputKey==`S3BucketName`].OutputValue' \
    --output text)

DB_ENDPOINT=$(aws cloudformation describe-stacks \
    --stack-name music-recommendation-platform \
    --query 'Stacks[0].Outputs[?OutputKey==`DatabaseEndpoint`].OutputValue' \
    --output text)

echo ""
echo "✅ Deployment complete!"
echo ""
echo "📝 Deployment Information:"
echo "=========================="
echo "API Endpoint: $API_ENDPOINT"
echo "S3 Bucket: $S3_BUCKET"
echo "Database Endpoint: $DB_ENDPOINT"
echo ""
echo "🔧 Next steps:"
echo "1. Initialize the database:"
echo "   mysql -h $DB_ENDPOINT -u admin -p music_platform < database/schema.sql"
echo ""
echo "2. Update client/index.html with your API endpoint"
echo ""
echo "3. Test the API:"
echo "   curl \"${API_ENDPOINT}recommendations?userId=user001\""
echo ""
