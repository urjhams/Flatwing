# Checkpoint 0 spikes

Throwaway code that answered the eight questions of checkpoint 0 (PLAN.md). The answers are in REPORT.md.
This folder goes when the real sites of checkpoint 1 replace it. Nothing here is product code.

| Folder | Question | Public address |
|---|---|---|
| `q1/flatwing`, `q1/lindenhof` | 1 and 4: two sites exchange a structured answer with no key, and the Ankommen guide answers from our page | https://flatwing-spike.pages.dev, https://lindenhof-spike.pages.dev |
| `answers-site` | 5: a card made a minute ago, read from another site, stored in D1 | https://answers-spike.pages.dev |
| `model` | 2: the free model on Workers AI, through a local relay | none |
| `phone` | 3: the prototype with a frame meter | https://flatwing-spike.pages.dev/phone/ |
| `pages`, `plan` | 7 and 8: small runners for pasted pages and plan pictures | none |

The sites need the challenge kit next to this repository (`../agentic-web`, https://github.com/cognizant-ai-labs/agentic-web).
Its browser runtime is not committed here. Copy it into a site before serving it:

    cp -R ../agentic-web/skills/agentify-website/runtime spike/q1/flatwing/runtime    # same for q1/lindenhof and answers-site/public

The database id in `answers-site/wrangler.jsonc` is the real one of the spike. It is no secret: it gives no access without a login to the account.

Prove all of it against the public addresses:

    cd spike/q1 && node prove.mjs --flatwing https://flatwing-spike.pages.dev --lindenhof https://lindenhof-spike.pages.dev --answers https://answers-spike.pages.dev
