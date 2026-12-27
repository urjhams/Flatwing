# Handoff

How to run, test and deploy each site, where each key goes, and what costs money. State of 26 December 2026. What is not finished is in `PARKED.md`, what was checked is in `REPORT.md`.

## What is public

| Site | Address | Cloudflare | Source |
|---|---|---|---|
| Flatwing, the product page | https://flatwing.pages.dev | Pages project `flatwing` | `sites/flatwing` |
| Lindenhof Homes, an invented company with its own agent | https://lindenhof-2zx.pages.dev | Pages project `lindenhof` | `sites/lindenhof` |
| Answer cards for owners without a website | https://answers-8o0.pages.dev | Pages project `answers` and the D1 database `answers` | `sites/answers` |
| Berlin landlords desk (unofficial): what the six city-owned companies say on their own pages | https://landlords-desk.pages.dev | Pages project `landlords-desk` | `sites/landlords-desk` |
| Spree Heat, an invented heat supplier with its own agent | https://spree-heat.pages.dev | Pages project `spree-heat` | `sites/spree-heat` |
| The relay: free model calls for the sites | https://relay.dimi-missing-moon.workers.dev | Worker `relay` and the D1 database `relay` | `sites/relay` |
| Plan reader demo | https://flatwing-spike.pages.dev/plan-reader/demo/ | Pages project `flatwing-spike` | `packages/plan-reader/demo` |

`lindenhof.pages.dev` belongs to somebody else: never link it. The three `-spike` projects and the D1 database `answers-spike` are from checkpoint 0 and go when Quân says so.

### What is deployed where

State of 27 December 2026, 00:10.

- **Flatwing** https://flatwing.pages.dev , **the answer cards** https://answers-8o0.pages.dev and **the demo company** https://lindenhof-2zx.pages.dev serve commit `702b5b8` (pull request 27) since 26 December, 11:44. **`dev` is ahead of them: it holds the fix of a hole in Flatwing (a link inside a pasted scam listing can be pressed in the assistant's reply), so Flatwing waits for a deploy. Lindenhof waits for one too, for its new waiting line.** The answer cards did not change.
- **Spree Heat and the landlords desk** serve commit `4fef4ea` (in `dev`) since 26 December, 01:10. Nothing later changes their files.
- **The preview** https://flatwing-spike.pages.dev/next/ serves `8cb1ad3` (the head of pull request 35) since 26 December, 22:51. The official check without its real model request passes there.
- **The relay** still gives one connection 900 neurons a day. Pull request 29, merged on 27 December, raises that to 2,500 in the code: run `wrangler deploy` in `sites/relay`. The landlords desk is in its list.
- When both change, deploy the answer cards together with Flatwing: an older Flatwing shows a trial card as a real one, and without the new answer cards "Try it as the owner" opens the normal form.

A build goes to the preview first. It goes to the final address only when its commit has passed review.

### Which branch holds what

- `dev` holds the pull requests 15 to 29 and 31 to 36 (31 contains 30). The last four, 34, 35, 36 and 29, were merged on 27 December 2026, 00:00. No pull request is open. What the final addresses serve is older (above).
- `main` moves only through `python3 scripts/studio/land.py checkpoint`, which reviews everything since the last checkpoint and then moves it (under the delegate grant) or asks Quân (`land.py promote`). `git log -1 origin/main` shows where it stands; before the checkpoint of 26 December it held checkpoint 0 only.
- The branches `plan/landlords-desk`, `plan/answers-trial`, `plan/directory`, `plan/rent-check`, `plan/remember` and `plan/design` are merged and still exist on GitHub. Deleting them is Quân's call.

## Before anything

- Node.js 22 or newer.
- The challenge kit next to this repository, as `../agentic-web`, at commit `1dea725`. The page's `copy-runtime.mjs` refuses another commit or a kit with local changes. The kit's runtime is never committed here: each site copies it in.
- `npm ci --prefix sites/flatwing` (three.js) and `npm ci --prefix packages/plan-reader` (jpeg-js). Nothing else is installed.
- wrangler is not a dependency of the sites. The only copy is in `spike/answers-site/node_modules`. It is logged in with `wrangler login`; there is no API token. When `spike/` goes, wrangler needs a new home first.

## Run the sites on this machine

Copy the generated files in, then start one server for each site. The server is the kit's `serve_site.mjs`:

    node sites/flatwing/copy-three.mjs && node sites/flatwing/copy-plan-reader.mjs && node sites/flatwing/copy-runtime.mjs ../agentic-web
    node sites/lindenhof/copy-runtime.mjs ../agentic-web
    node ../agentic-web/skills/agentify-website/scripts/serve_site.mjs . --port 8080
    node ../agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/lindenhof --port 8081

Then open http://localhost:8080/sites/flatwing/ . The path counts: the answer card site leads back to exactly this address.

**How a local page finds the other sites.** `sites/flatwing/data/directory.json` is the one list. A line can have a `local` address, and it counts only when Flatwing itself runs on this machine (`addressOf` in `js/directory.js`):

| Site | Asked from a local page at |
|---|---|
| Lindenhof Homes | http://localhost:8081 |
| Answer cards | http://localhost:8791 |
| Landlords desk | its public address: the line has no `local` |
| Ankommen registration guide | its public address: it belongs to another team |

- **Answer cards.** They need their functions and a database, so a static server is not enough. `wrangler pages dev` in `sites/answers` on port 8791, with a local D1 database loaded from `schema.sql`, is the way; this was not run. The browser check of 25 December ran the site's own functions on the tests' stand-in for the database (`sites/answers/tests/fake_d1.mjs`) in a small server of its own.
- **Landlords desk.** To see it alone: `node sites/landlords-desk/copy-runtime.mjs ../agentic-web`, then serve `sites/landlords-desk` on any port. To let a local Flatwing ask that copy, map the name `landlords-desk.pages.dev` to it in a test browser, as the check of 25 December did. A `local` line in the directory would do it too, but every line there is Quân's to approve (D-022).
- **The policy header.** `_headers` names only the public hosts. A server that sends Flatwing's policy from this machine blocks the local sites, so leave the policy out there. The official check needs the other headers.

## Test

    node --test "sites/**/*.test.mjs" "packages/*/tests/*.test.mjs"

The whole suite, about a minute. Four layout tests in `sites/answers` skip where Chrome cannot start, and one in `sites/lindenhof` where the kit is not beside the repository. The flows of the page alone: `node --test "sites/flatwing/flows/*.test.mjs"`.

- Planted bugs in the core: `python3 scripts/studio/planted_bugs.py --mutants docs/agent/mutants.json`
- What goes into a deploy of the page: `node sites/flatwing/scripts/check_deploy.mjs <folder>`
- The official check of the challenge: `node ../agentic-web/conformance/check_site.mjs <address>`. With `--scripted-only` it needs no key and skips its one real model request.

## Deploy

    scripts/deploy/site.sh flatwing
    scripts/deploy/site.sh lindenhof
    scripts/deploy/site.sh spree-heat
    scripts/deploy/site.sh answers
    scripts/deploy/site.sh landlords-desk

The script copies the generated files in, stages the site without tests and tools, and uploads it to the Pages project of the same name. `--stage-only` after the name stops before the upload and prints the folder; any other second word stops the script. It stops when a copy step fails, refuses to upload while the site's folder holds uncommitted or untracked files, and prints the commit it uploads. It does not check that this commit is the reviewed one: deploy from a clean checkout of it. After every deploy run the official check on the address.

The relay is a Worker, not a Pages project: in `sites/relay` run `wrangler deploy`, then `node sites/relay/scripts/probe.mjs https://relay.dimi-missing-moon.workers.dev/v1`.

The relay answers only pages whose address is on its list, `PAGES` in `sites/relay/src/worker.js`: `flatwing`, `flatwing-spike`, `lindenhof-2zx`, `answers-8o0`, `spree-heat` and `landlords-desk`, each on `pages.dev`, and any port of this machine. A new or renamed site must be added there and the relay deployed, or its assistant gets "This relay answers only for the pages of its own project."

Before a demo, or after a day of testing from one connection, clear the counts per address and keep the day's total: `wrangler d1 execute relay --remote --command "DELETE FROM hits WHERE who != 'everybody'"`. One connection gets 60 model calls and 2,500 neurons a day, the whole relay 240 calls and 9,000 neurons. The 2,500 are in the code since 26 December 2026; the deployed relay keeps 900 until `wrangler deploy` has run.

Only once per project, and already done for all of them:

- `wrangler pages project create <name> --production-branch main --force`. Without `--force` wrangler asks a question and stops.
- For the answer cards: `wrangler d1 create answers`, its id into `sites/answers/wrangler.jsonc`, then `wrangler d1 execute answers --remote --file sites/answers/schema.sql`. The same for the relay with the name `relay`.

If the address of another site changes, change its line in `sites/flatwing/data/directory.json` and run `node sites/flatwing/scripts/build_directory.mjs`. It writes the address into `_headers`, `agent-manifest.json` and `links.json`; the deploy check stops when the four disagree. `sites/flatwing/data/README.md` explains the fields.

The Cloudflare account also holds Quân's own website and older projects. Create or change only `flatwing`, `lindenhof`, `answers`, `landlords-desk`, `relay`, `spree-heat` and their `-spike` versions.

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
