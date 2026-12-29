
#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

OUT="$ROOT/.amplify-hosting"
COMPUTE="$OUT/compute/default"
STATIC="$OUT/static"

rm -rf "$OUT"
mkdir -p "$COMPUTE" "$STATIC"

# Copy frontend build
cp -a dist/. "$COMPUTE/dist/"
cp -a dist/. "$STATIC/"

# Create a minimal backend package
cat > "$COMPUTE/package.json" <<'PACKAGE_JSON'
{
  "private": true,
  "type": "module",
  "dependencies": {
    "@google/genai": "^2.4.0",
    "bcryptjs": "^3.0.3",
    "cookie-parser": "^1.4.7",
    "dotenv": "^17.2.3",
    "exceljs": "^4.4.0",
    "express": "^4.21.2",
    "express-rate-limit": "^8.7.4",
    "helmet": "^8.3.0",
    "jsonwebtoken": "^9.0.3",
    "pg": "^8.23.1",
    "zod": "^4.6.7"
  }
}
PACKAGE_JSON

# Install production backend dependencies only
(
  cd "$COMPUTE"
  npm install --omit=dev --no-audit --no-fund --package-lock=false
)

# Bundle the TypeScript server and local imports
./node_modules/.bin/esbuild server.ts \
  --bundle \
  --platform=node \
  --target=node22 \
  --format=esm \
  --packages=external \
  --outfile="$COMPUTE/index.js"

# Copy Amplify deployment manifest
cp deploy-manifest.json "$OUT/deploy-manifest.json"

echo "Amplify deployment bundle created at .amplify-hosting"
