#!/usr/bin/env bash
# Static preview build (no server routes). Output: ./out
set -e
cd "$(dirname "$0")/.."
mv src/app/api /tmp/3dp-api-stash
trap 'mv /tmp/3dp-api-stash src/app/api 2>/dev/null || true' EXIT
STATIC_EXPORT=1 npx next build

# Artifact hosting reserves names starting with "_": move ./_next -> ./nx
if [ -n "$ASSET_PREFIX" ]; then
  mv out/_next out/nx
  grep -rl '_next/' out --include='*.html' --include='*.js' --include='*.css' --include='*.txt' | xargs sed -i 's#\./_next/#./nx/#g; s#/_next/static/#/nx/static/#g'
  rm -f out/_not-found.html out/_not-found.txt
  find out/nx -name '_*' -delete
fi
