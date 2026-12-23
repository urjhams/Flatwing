# Assumptions

One line per choice the lead took without asking. Quân can overrule any of them.

- 23 Dec: "P0" in the first message was read as checkpoint 0 of PLAN.md.
- 23 Dec: Spike sites are classic Cloudflare Pages projects (`--force`), so their addresses are `*.pages.dev` as in live-demo.md, not `*.workers.dev`.
- 23 Dec: Answer cards are stored in D1, not KV, because a KV write can take 60 seconds or more to show elsewhere.
- 23 Dec: The code of an answer card goes into the chat on every portal. First this was my reading for WG-Gesucht and ImmoScout24 only; UPDATE.md decision 5 made it the rule for all.
- 23 Dec: fit.js: only money asked before a viewing is a hard sign, as the SPEC table says. A deposit due before or at signing the contract is no sign. The first build had made it hard, and honest clauses turned red.
- 23 Dec: fit.js, third try with a different approach after two rounds of word rules failed an independent check: red only for clear cases, an unclear line becomes a yes or no question to the visitor (`ask`, `confirmed`). Written into SPEC section 3.
- 23 Dec: fit.js: with no city figure to compare, the headline is "Not compared with the city yet." The sentence "Nothing contradicts the city" would claim a check that never ran. Written into SPEC section 3.
- 23 Dec: fit.js: the two signs that come from an answer (the company does not know the flat, the code belongs to another listing) show who answered instead of a line of the listing. Written into SPEC section 3.
- 23 Dec: fit.js: a demand under a heading of other offers on the page ("Ähnliche Anzeigen") is never a sign for this flat. A clear one becomes a question, so nothing is dropped silently. Only a line that is a heading by itself cuts the page: a first version cut at any line with such words and hid real demands.
- 23 Dec: The review fix for "a warm rent read as the cold rent" in read_input.js was taken back after three tries, because each broke other honest rent lines. Parked with its tests as todo.
- 23 Dec: fit.js: the floor sign starts at listed floor > register floors + 1 (one level for the attic). The 22 honest houses need this reading.
- 23 Dec: fit.js: the date of a city figure comes in with the figure. Without a date the sign carries `date: null` and the page must say that the date is not known.
- 23 Dec: The four corners for plan photos live in `packages/plan-reader/ui/` with a demo page, because the product page does not exist before checkpoint 1. The page's plan step mounts the same component.
- 23 Dec: Question 2 ran through `wrangler dev` with the AI binding, not through a deployed relay. Nothing was created for it.

## Checkpoint 1, setup (23 December)

- Product Studio 3.10.0 is set up with state event and plan profile max. This machine's stored default said pro; PLAN.md describes workflows, opus for the World lane and the lenses, so max was taken. Change it with `python3 scripts/studio/studio.py set plan=pro`.
- Search is the built-in one. No design tool: the reference and the taste board decide the look. The studio block is pinned in `AGENTS.md`.
- The lanes of PLAN.md are in `.product-studio/team.json`, with one more for the lead's own files. Tests of the data lane live in `sites/flatwing/data/tests`, of the world lane in `sites/flatwing/js/world/tests`, browser flows in `sites/flatwing/flows`, because two lanes may not own one folder.
- The delegate grant was not turned on by the agent. Its hour, its spending cap, its packages and its domains are Quân's to give.
- The two portal links from the phone visit were not opened. ImmoScout24 and Kleinanzeigen forbid reading by a program.
- Quân's fix for careless corners (`square.js`, `tests/careless.test.mjs`) was taken from `fix/square-corners` as it is. The lane's own careless-corners test and fix were stopped and dropped.
- Decided by Quân on 23 December: MIT licence; the card code goes into the chat (lock, demo script, completion bar and prototype changed); a mixed offer and a commission outside a listed company are questions; English listings are read in checkpoint 1; `own_drawing.png` is 19.9 m² for the bedroom and 72.3 m² in all.
- `.product-studio/reference/README.md` still calls screen 15 "The code for the listing". It was not in the list of files to change, so it stays.
