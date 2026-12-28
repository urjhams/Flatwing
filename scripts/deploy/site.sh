#!/bin/sh
# Stage one site into a clean folder and deploy it to its Cloudflare Pages project.
#   scripts/deploy/site.sh flatwing|lindenhof|spree-heat|answers|landlords-desk [--stage-only]
# A deploy publishes only committed files and prints the commit; --stage-only also stages unfinished work.
# Needs Node.js 22, the challenge kit next to this repository (or KIT=<path>) and a wrangler login
# (WRANGLER=<path> if it is not the copy under spike/). HANDOFF.md has the rest.
set -eu
site=${1:-}
root=$(cd "$(dirname "$0")/../.." && pwd)
kit=${KIT:-$root/../agentic-web}
wrangler=${WRANGLER:-$root/spike/answers-site/node_modules/.bin/wrangler}
usage() { echo "usage: $0 flatwing|lindenhof|spree-heat|answers|landlords-desk [--stage-only]" >&2; exit 2; }
[ $# -le 1 ] || { [ $# -eq 2 ] && [ "$2" = --stage-only ]; } || usage
case $site in
  flatwing|lindenhof|spree-heat|answers|landlords-desk) out=$(mktemp -d "${TMPDIR:-/tmp}/deploy-$site.XXXXXX") ;;
  *) usage ;;
esac
case $site in
  flatwing)
    cd "$root/sites/flatwing"
    # One command a line: set -e does not stop when an earlier command of an && chain fails.
    node copy-three.mjs
    node copy-plan-reader.mjs
    node copy-readers.mjs
    node copy-runtime.mjs "$kit"
    rsync -a --exclude .claude --exclude node_modules --exclude tests --exclude flows --exclude scripts --exclude /licences \
      --exclude 'package*.json' --exclude 'copy-*.mjs' --exclude .gitignore \
      --exclude js/world/tests --exclude js/world/demo.html --exclude data/tests ./ "$out/"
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
# Only committed files are published. Ignored files and what is never staged do not count. git runs on its own
# line so that set -e stops the script when it fails.
case $site in
  flatwing) unstaged=':(exclude,glob)**/flows/** :(exclude)js/world/demo.html' ;;
  answers) unstaged= ;;
  *) unstaged=':(exclude,glob)**/README.md' ;;
esac
set -f
changed=$(git -C "$root/sites/$site" status --porcelain --untracked-files=all -- . ':(exclude,glob)**/.claude/**' \
  ':(exclude,glob)**/node_modules' ':(exclude,glob)**/node_modules/**' ':(exclude,glob)**/tests/**' $unstaged)
if [ -n "$changed" ]; then
  printf 'not deployed: commit or remove these files first\n%s\n' "$changed" >&2
  exit 1
fi
commit=$(git -C "$root" rev-parse HEAD)
echo "deploying commit $commit"
"$wrangler" pages deploy "$out" --project-name "$site" --branch main
