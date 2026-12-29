#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

OUT="$ROOT/.amplify-hosting"
COMPUTE="$OUT/compute/default"
STATIC="$OUT/static"

rm -rf "$OUT"
mkdir -p "$COMPUTE" "$STATIC"

# Express serves the SPA fallback from dist; Amplify serves fingerprinted assets directly.
cp -a dist/. "$COMPUTE/dist/"
cp -a dist/. "$STATIC/"
cp -a node_modules "$COMPUTE/node_modules"

# Bundle the TypeScript server and its local imports; keep npm packages external.
./node_modules/.bin/esbuild server.ts \
  --bundle \
  --platform=node \
  --target=node22 \
  --format=esm \
  --packages=external \
  --outfile="$COMPUTE/index.js"

# The compute entrypoint is ESM and resolves external dependencies from this folder.
cat > "$COMPUTE/package.json" <<'PACKAGE_JSON'
{
  "private": true,
  "type": "module"
}
PACKAGE_JSON

cp deploy-manifest.json "$OUT/deploy-manifest.json"

echo "Amplify deployment bundle created at .amplify-hosting"
