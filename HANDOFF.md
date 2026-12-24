# Handoff

How to run, test and deploy each site, where each key goes, and what costs money. State of 24 December 2026. What is not finished is in `PARKED.md`, what was checked is in `REPORT.md`.

## What is public

| Site | Address | Cloudflare | Source |
|---|---|---|---|
| Flatwing, the product page | https://flatwing.pages.dev | Pages project `flatwing` | `sites/flatwing` |
| Lindenhof Homes, an invented company with its own agent | https://lindenhof-2zx.pages.dev | Pages project `lindenhof` | `sites/lindenhof` |
| Answer cards for owners without a website | https://answers-8o0.pages.dev | Pages project `answers` and the D1 database `answers` | `sites/answers` |
| Spree Heat, an invented heat supplier with its own agent | https://spree-heat.pages.dev | Pages project `spree-heat` | `sites/spree-heat` |
| The relay: free model calls for the sites | https://relay.dimi-missing-moon.workers.dev | Worker `relay` and the D1 database `relay` | `sites/relay` |
| Plan reader demo | https://flatwing-spike.pages.dev/plan-reader/demo/ | Pages project `flatwing-spike` | `packages/plan-reader/demo` |

`lindenhof.pages.dev` belongs to somebody else: never link it. The three `-spike` projects and the D1 database `answers-spike` are from checkpoint 0 and go when Quân says so.

Until their pull requests are merged, the product page is on the branch `work/weak-points` (pull requests 6, 7 and 8), Spree Heat on `lane/spree-heat` (9) and the relay on `lane/relay`, not on `dev` or `main`. Each public address was deployed from its branch on 24 December.

## Before anything

- Node.js 22 or newer.
- The challenge kit next to this repository, as `../agentic-web`, at commit `1dea725`. The page's `copy-runtime.mjs` refuses another commit or a kit with local changes. The kit's runtime is never committed here: each site copies it in.
- `npm ci --prefix sites/flatwing` (three.js) and `npm ci --prefix packages/plan-reader` (jpeg-js). Nothing else is installed.
- wrangler is not a dependency of the sites. The only copy is in `spike/answers-site/node_modules`. It is logged in with `wrangler login`; there is no API token. When `spike/` goes, wrangler needs a new home first.

## Run a site on this machine

Copy the generated files in, then serve the repository root with any static server:

    node sites/flatwing/copy-three.mjs && node sites/flatwing/copy-plan-reader.mjs && node sites/flatwing/copy-runtime.mjs ../agentic-web
    node sites/lindenhof/copy-runtime.mjs ../agentic-web
    python3 -m http.server 8080

Then open http://localhost:8080/sites/flatwing/ or http://localhost:8080/sites/lindenhof/ . The page asks the public partner sites, also from this machine.

The answer card site needs its functions and a database, so a static server is not enough. `wrangler pages dev` in `sites/answers` with a local D1 database loaded from `schema.sql` is the way; this was not run in checkpoint 1, the tests use a stand-in database.

## Test

    node --test "sites/**/*.test.mjs" "packages/*/tests/*.test.mjs"

The whole suite, under a minute. The flows of the page alone: `node --test "sites/flatwing/flows/*.test.mjs"`.

- Planted bugs in the core: `python3 scripts/studio/planted_bugs.py --mutants docs/agent/mutants.json`
- What goes into a deploy of the page: `node sites/flatwing/scripts/check_deploy.mjs <folder>`
- The official check of the challenge: `node ../agentic-web/conformance/check_site.mjs <address>`. With `--scripted-only` it needs no key and skips its one real model request.

## Deploy

    scripts/deploy/site.sh flatwing
    scripts/deploy/site.sh lindenhof
    scripts/deploy/site.sh spree-heat
    scripts/deploy/site.sh answers

The script copies the generated files in, stages the site without tests and tools, and uploads it to the Pages project of the same name. `--stage-only` after the name stops before the upload and prints the folder. After every deploy run the official check on the address.

The relay is a Worker, not a Pages project: in `sites/relay` run `wrangler deploy`, then `node sites/relay/scripts/probe.mjs https://relay.dimi-missing-moon.workers.dev/v1`.

The relay answers only pages whose address is on its list (`sites/relay/src/worker.js`): a new or renamed site must be added there, or its assistant gets "This relay answers only for the pages of its own project."

Before a demo, or after a day of testing from one connection, clear the counts per address and keep the day's total: `wrangler d1 execute relay --remote --command "DELETE FROM hits WHERE who != 'everybody'"`. One connection gets 60 model calls and 900 neurons a day.

Only once per project, and already done for all of them:

- `wrangler pages project create <name> --production-branch main --force`. Without `--force` wrangler asks a question and stops.
- For the answer cards: `wrangler d1 create answers`, its id into `sites/answers/wrangler.jsonc`, then `wrangler d1 execute answers --remote --file sites/answers/schema.sql`. The same for the relay with the name `relay`.

If a partner address changes, the page names it in four places: `js/ui/partner_config.js`, `agent-manifest.json`, `_headers` (the policy header) and the constants in `flows/deploy.test.mjs` and `flows/partners_public.test.mjs`.

The Cloudflare account also holds Quân's own website and older projects. Create or change only `flatwing`, `lindenhof`, `answers`, `relay`, `spree-heat` and their `-spike` versions.

## Keys

| Key | Where it goes | Who needs it |
|---|---|---|
| `CONFORMANCE_OTARI_API_KEY` | `.env.local` in the repository root, which git ignores | Only the official check, for its one real model request |
| A visitor's own AI key | The visitor types it into the page ("Use your own AI key"). It stays in that browser and goes only to the model router | Nobody who builds or deploys |
| Cloudflare | `wrangler login` on this machine | Whoever deploys |

No site needs a key to be deployed or to work. Without a key the page does everything except free questions to the assistant.

## What costs money

- Cloudflare: nothing. All projects are on the free plan and the spending cap of the run is 0.
- The Otari key: the official check sends one real model request per site. What that costs was not measured.
- The relay uses Workers AI. The free plan gives 10,000 neurons a day and calls beyond it fail. On a paid Workers plan calls beyond it would be billed, so the relay keeps its own budget of 9,000 neurons a day and reserves the worst case of every call before it is made (`sites/relay/src/limits.js`). Other use of Workers AI on the same account comes out of the same free amount.
- No other paid service is used.
