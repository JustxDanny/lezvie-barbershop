#!/usr/bin/env bash
# Stage only the public site into _site/, then deploy that to Netlify.
# Deploying --dir=. publishes tasks/, v2/, Videos/, Barbers/ to the open internet.
#
#   bash scripts/deploy.sh                      stage into _site/ and deploy
#   bash scripts/deploy.sh --stage-only [dir]   stage only, deploy nothing
#                                               (dir must be new or empty)
#
# Site id comes from .netlify/state.json (gitignored) — run `netlify link` if missing.
set -euo pipefail
cd "$(dirname "$0")/.."

PUBLISH="_site"

STAGE_ONLY=0
if [ "${1:-}" = "--stage-only" ]; then
  STAGE_ONLY=1
  PUBLISH="${2:-_site}"
elif [ $# -gt 0 ]; then
  echo "Unknown argument: $1" >&2
  exit 2
fi

# Start from an empty folder every time. Copying over the previous stage kept
# files that were already deleted from the repo, and published them again.
# Only the generated _site/ is ever cleared, never a folder passed by hand.
if [ "$PUBLISH" = "_site" ]; then
  rm -rf -- _site
elif [ -e "$PUBLISH" ] && [ -n "$(ls -A "$PUBLISH")" ]; then
  echo "Refusing to stage into $PUBLISH: it is not empty" >&2
  exit 2
fi

mkdir -p "$PUBLISH"
cp index.html robots.txt sitemap.xml llms.txt "$PUBLISH/"
cp 1717b033d8208f83d9472e61fb8cb245.txt "$PUBLISH/" # IndexNow key: public by design, must sit at the site root
cp 404.html _headers "$PUBLISH/"
if [ -f _redirects ]; then cp _redirects "$PUBLISH/"; fi
cp -r css js img fonts "$PUBLISH/"

echo "Staged $(du -sh "$PUBLISH" | cut -f1) into $PUBLISH/"
if [ "$STAGE_ONLY" = 1 ]; then exit 0; fi

npx netlify deploy --prod --dir="$PUBLISH"
