#!/usr/bin/env bash
# Build the React frontend and deploy it to S3, then invalidate CloudFront.
#
# Usage:
#   bash deploy/deploy-frontend.sh
#
# Prerequisites:
#   - AWS CLI installed and configured (aws configure)
#   - jq installed (brew install jq / apt install jq)
#   - Fill in the three variables below

set -euo pipefail

# ── Configuration — update these before running ───────────────────────────────
S3_BUCKET="quillara-frontend"                # Your S3 bucket name
CLOUDFRONT_DIST_ID="E1FHU67PYPAJ10"          # Your CloudFront distribution ID
API_URL="https://api.quillara.org"           # Your API domain (used at build time)
SENTRY_DSN="https://8e19190bcfa1b9d0f26164c0c5ab465a@o4511395469131776.ingest.us.sentry.io/4511395551772672"                                # Sentry DSN for frontend (optional)
POSTHOG_KEY="phc_BjTvGE6iK4ravQTPXJnNQeR5zoB9mGfz9ME3ME8rpBwy"                               # PostHog project API key (optional)
POSTHOG_HOST="https://us.i.posthog.com"      # PostHog host
# ─────────────────────────────────────────────────────────────────────────────

FRONTEND_DIR="$(cd "$(dirname "$0")/../Frontend" && pwd)"

echo "Building frontend..."
echo "  API URL : $API_URL"
echo "  Bucket  : $S3_BUCKET"
echo ""

cd "$FRONTEND_DIR"

# Install deps if node_modules is missing or stale
if [ ! -d node_modules ]; then
    echo "Installing npm dependencies..."
    npm ci
fi

# Bake env vars into the static build
VITE_API_BASE_URL="$API_URL" \
VITE_SENTRY_DSN="$SENTRY_DSN" \
VITE_POSTHOG_KEY="$POSTHOG_KEY" \
VITE_POSTHOG_HOST="$POSTHOG_HOST" \
npm run build

echo ""
echo "Uploading to S3..."
aws s3 sync dist/ "s3://${S3_BUCKET}/" \
    --delete \
    --cache-control "public, max-age=31536000, immutable" \
    --exclude "index.html"

# index.html must not be cached — browsers need the latest entry point
aws s3 cp dist/index.html "s3://${S3_BUCKET}/index.html" \
    --cache-control "no-cache, no-store, must-revalidate" \
    --content-type "text/html"

echo ""
echo "Invalidating CloudFront cache..."
INVALIDATION_ID=$(aws cloudfront create-invalidation \
    --distribution-id "$CLOUDFRONT_DIST_ID" \
    --paths "/*" \
    --query "Invalidation.Id" \
    --output text)

echo "  Invalidation ID: $INVALIDATION_ID"
echo ""
echo "Frontend deployed successfully."
echo "  URL: https://$(aws cloudfront get-distribution \
    --id "$CLOUDFRONT_DIST_ID" \
    --query "Distribution.DomainName" \
    --output text)"
