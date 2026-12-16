#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

: "${BACKEND_MIGRATION_DATABASE_URL:?Set the production database URL as a Workers Builds secret}"

DATABASE_URL="$BACKEND_MIGRATION_DATABASE_URL" \
  DATABASE_SSL=true \
  PGOPTIONS='-c lock_timeout=3000 -c statement_timeout=60000' \
  pnpm --filter backend exec node --import tsx ./node_modules/typeorm/cli.js \
    migration:run -d src/database/data-source.ts

commit=$(git rev-parse --short HEAD)
WRANGLER_BUILD_PLATFORM=node pnpm dlx wrangler@4.173.1 deploy \
  --message "Deploy Unobreak backend from $commit"
