#!/bin/sh
# Stage one site into a clean folder and deploy it to its Cloudflare Pages project.
#   scripts/deploy/site.sh flatwing|lindenhof|spree-heat|answers|landlords-desk [--stage-only]
# Needs Node.js 22, the challenge kit next to this repository (or KIT=<path>) and a wrangler login
# (WRANGLER=<path> if it is not the copy under spike/). HANDOFF.md has the rest.
set -eu
site=${1:-}
root=$(cd "$(dirname "$0")/../.." && pwd)
kit=${KIT:-$root/../agentic-web}
wrangler=${WRANGLER:-$root/spike/answers-site/node_modules/.bin/wrangler}
case $site in
  flatwing|lindenhof|spree-heat|answers|landlords-desk) out=$(mktemp -d "${TMPDIR:-/tmp}/deploy-$site.XXXXXX") ;;
  *) echo "usage: $0 flatwing|lindenhof|spree-heat|answers|landlords-desk [--stage-only]" >&2; exit 2 ;;
esac
case $site in
  flatwing)
    cd "$root/sites/flatwing"
    node copy-three.mjs && node copy-plan-reader.mjs && node copy-runtime.mjs "$kit"
    rsync -a --exclude .claude --exclude node_modules --exclude tests --exclude flows --exclude scripts \
      --exclude 'package*.json' --exclude 'copy-*.mjs' --exclude .gitignore \
      --exclude js/world/tests --exclude data/tests ./ "$out/"
    node scripts/check_deploy.mjs "$out" ;;
  lindenhof|spree-heat|landlords-desk)
    cd "$root/sites/$site"
    node copy-runtime.mjs "$kit"
    rsync -a --exclude .claude --exclude node_modules --exclude tests --exclude 'package*.json' \
      --exclude 'copy-*.mjs' --exclude .gitignore --exclude README.md ./ "$out/" ;;
  answers)
    # wrangler.jsonc names the folder (public), the functions and the database, so deploy from the site folder.
    cd "$root/sites/answers"
    node copy-runtime.mjs "$kit"
    out=public ;;
esac
if [ "${2:-}" = --stage-only ]; then echo "$out"; exit 0; fi
"$wrangler" pages deploy "$out" --project-name "$site" --branch main
