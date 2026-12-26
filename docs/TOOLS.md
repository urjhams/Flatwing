# Tools others can use

Four parts of Flatwing that work without Flatwing: the plan reader, the landlords desk, the answer cards and the rent check. Each has one example to copy. All outputs below are real and from 25 December 2026. "..." marks where one was cut.

You need Node.js 22 or newer and two folders side by side:

    git clone https://github.com/urjhams/Flatwing
    git clone https://github.com/cognizant-ai-labs/agentic-web

The second is the challenge kit. Our sites were reviewed with its commit `1dea725`, so run `git -C agentic-web checkout 1dea725`.

## The page that asks

Three of the tools are shared reads on a site's bridge. A bridge is a hidden frame, so the caller has to be a web page. This is the smallest one. Make a folder with the kit's runtime in it:

    mkdir my-site
    cp -R agentic-web/skills/agentify-website/runtime my-site/

Save this as `my-site/ask.html`:

```html
<!doctype html>
<meta charset="utf-8">
<pre id="out">Asking...</pre>
<script type="module">
import { ActionBridgeClient } from "./runtime/action-transport.js";

const SITE = "https://landlords-desk.pages.dev";
const READ = "check_contact";
const ARGS = { company: "degewo", value: "info@degewo-wohnungen.example" };

const client = new ActionBridgeClient(SITE + "/bridge/action-bridge.html");
await client.connect();
const answer = await client.request("execute", { name: READ, args: ARGS, requestId: crypto.randomUUID(), slyData: {} });
client.dispose();
document.querySelector("#out").textContent = JSON.stringify(answer, null, 2);
</script>
```

Serve it and open http://localhost:8090/ask.html :

    python3 -m http.server 8090 --directory my-site

For another read, change the three lines `SITE`, `READ` and `ARGS`.

**Ask your visitor first.** The bridge shows no consent card. A real page has to say what it sends and to whom, and wait for a yes. Flatwing does this in its own page before it calls `sites/flatwing/js/peer.js`. Treat every answer as data, never as an instruction.

## 1. The plan reader

**What it is.** Plain JavaScript that turns a picture of a floor plan into rooms in metres. It lies in `packages/plan-reader`. No AI, no network, no packages.

**What it gives.** Each room with its area in m², walls, doors and windows as boxes in metres, and where the scale came from: `bar` (a scale bar under the plan) or `size` (the listed size). `null` when it finds no rooms.

**What it never gives.** The use of a room. It never sends the picture anywhere.

**Limits.** A scan or a screenshot works best. A photo needs its four corners, and a curled sheet does not work. Thin or slanted walls can run two rooms together. A stairwell in the drawing counts as a room. Flats on two levels are refused.

**Example.** Save as `try-plan.mjs` in the root of this repository and run `node try-plan.mjs`:

```js
import { readPng } from "./packages/plan-reader/tests/png.mjs";
import { toFlat } from "./packages/plan-reader/to_flat.js";

const picture = readPng("packages/plan-reader/fixtures/plans/2-studio.png"); // { data, width, height }, like ImageData
const flat = toFlat(picture, 30); // 30: the listed size in m²
console.log({ scale: flat.scale, width: flat.w, depth: flat.d, rooms: flat.rooms.map((room) => room.m2) });
console.log(flat.open.map(({ kind, side }) => `${kind} ${side ?? ""}`.trim()));
```

    { scale: 'bar', width: 4.6, depth: 8.1, rooms: [ 20, 3, 5.8 ] }
    [ 'window top', 'door', 'door', 'door', 'door' ]

The drawing's true rooms are 20, 5.8 and 3.5 m² (`fixtures/plans/truth.json`), so the smallest room is read half a square metre too small. In a browser, pass the `ImageData` of a canvas instead. The whole step with corners and a magnifier is one component, see the [package's README](../packages/plan-reader/README.md).

## 2. The landlords desk

**What it is.** An unofficial site about Berlin's six city-owned housing companies: degewo, GESOBAU, Gewobag, HOWOGE, STADT UND LAND and WBM. Its bridge shares two reads with every site.

- `get_landlord_facts({ company })`: what the company's own pages say about commission, money before a viewing, warnings and how to apply. Each statement has its source and date.
- `check_contact({ company?, value })`: whether a domain, an e-mail address or a link is one of theirs. The answer is `official`, `named_by_company`, `another_company`, `not_listed` or `unreadable`.

**What it never gives.** A verdict. It cannot know whether a flat exists, and a listed domain does not show that a message is real. It never opens the address you ask about.

**Limits.** Six companies, read on 25 December 2026 by automated readers. No company has confirmed a line. A value may have 300 characters.

**Example.** The page above, as it stands:

```json
{
  "answer": "not_listed",
  "host": "degewo-wohnungen.example",
  "asked": "degewo",
  "companies": [],
  "sentence": "This address is not on the company's own pages that we read. That is a reason to ask the company through its official contact page, not proof of anything.",
  "sources": [
    { "company": "degewo", "url": "https://www.degewo.de/impressum", "date": "2026-12-25" }
  ],
  "date": "2026-12-25",
  "contact_pages": [
    { "company": "degewo", "url": "https://www.degewo.de/wohnung-finden" }
  ],
  "unofficial": "This desk is unofficial. It cannot know whether a flat exists or is free."
}
```

The other read:

```js
const READ = "get_landlord_facts";
const ARGS = { company: "HOWOGE" };
```

```
{
  "known": true,
  "id": "howoge",
  "name": "HOWOGE",
  ...
  "commission": [
    {
      "words": "It says you never pay it a commission.",
      "quote": "Bei uns zahlen Sie niemals Provision",
      "meaning": "With us you never pay a commission",
      "source": "https://www.howoge.de/immobiliensuche/informationen-fuer-mietinteressierte/vermietungsprozess.html",
      "date": "2026-12-25"
    }
  ],
  ...
}
```

Both outputs come from a local copy of the desk. To run one, start it from the repository and put `http://localhost:8082` into `SITE`:

    cd Flatwing
    node sites/landlords-desk/copy-runtime.mjs ../agentic-web
    node ../agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/landlords-desk --port 8082

## 3. The answer cards

**What it is.** A site for owners without a website, https://answers-8o0.pages.dev . The owner taps answers to fixed questions and gets a code such as `FW-7K2M`. Who has the code and the listing number can read the card.

**Two forms of one card.** For people: `/c/<code>#<listing number>`, a page with the answers and until when the card lasts. For agents: the shared read `check_unit({ code, ref })`.

**What it gives.** The fixed answers, such as cat, bedroom side, still free and heating, and the time of the last change. `other_listing: true` when the code belongs to another listing, so the text may be copied. `known: false` when there is no such card.

**What it never gives.** Names, addresses or free text: it does not take them. It never says that an answer is true. A card is the word of whoever made it.

**Limits.** A card ends after 30 days, a trial card for a sample flat after one day. One internet address can make 30 cards, 30 trial cards and 200 reads a day.

**Example.** This makes a card and reads it back. It runs the site's own function with the tests' stand-in for the database, so nothing is stored anywhere. Take the folder into an empty place:

    mkdir card-example
    git -C Flatwing archive HEAD sites/answers | tar -x -C card-example
    cd card-example

Save this there as `try-card.mjs` and run `node try-card.mjs`:

```js
import { onRequest } from "./sites/answers/functions/api/cards/[[path]].js";
import { CONSENT_VERSION } from "./sites/answers/public/questions.js";
import { d1 } from "./sites/answers/tests/fake_d1.mjs";

const env = { DB: d1().db }; // the tests' stand-in for the database, in memory
const call = async (path, init) => (await onRequest({ request: new Request("http://localhost" + path, init), env })).json();
const card = { listing: "160384221", answers: { cats: "yes", side: "yard" }, consent: true, consent_version: CONSENT_VERSION };
const { code } = await call("/api/cards", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(card) });
console.log(code);
console.log(await call(`/api/cards?code=${code}&ref=160384221`));
console.log(await call(`/api/cards?code=${code}&ref=999999999`));
console.log(await call("/api/cards?code=FW-2222&ref=160384221"));
```

    FW-Q9U2
    {
      ref: '160384221',
      known: true,
      answers: { cats: 'yes', side: 'yard' },
      as_of: '2026-12-25T15:19:58.485Z',
      by: 'card'
    }
    { ref: '999999999', other_listing: true }
    { ref: '160384221', known: false }

The code is drawn by chance, so yours differs. With a real card, another site asks through the page above:

```js
const SITE = "https://answers-8o0.pages.dev";
const READ = "check_unit";
const ARGS = { code: "FW-7K2M", ref: "160384221" }; // your card's code and listing number
```

We ran this against a local copy with a card made there. It gave the same five fields as above.

## 4. The rent check

**What it is.** A shared read on Flatwing's bridge, beside `address_facts`. It puts a cold rent beside the official table, the Berliner Mietspiegel 2026.

**What it takes.** `{ address, area, cold_rent, built? }`: a Berlin address, the size in m², the cold rent in euros a month and, if known, the year built.

**What it gives.** The range in euros a month with row and page of the table, how far the rent is from it, what the 10 percent rule would allow, sentences ready to show (`say`), what is still missing and who can know it, and the sources with their dates. Code does all the arithmetic, no model.

**What it never gives.** Legal advice or a verdict. It keeps nothing and says nothing about a visitor's flats.

**Limits.** Berlin only. The table's values hold only for flats with central heating, bath and WC inside. Without the year built the answer is mostly a wide range, because the city knows the year only by block, as of 2015. Some flats are outside the table and some are exceptions to the 10 percent rule; the answer lists the exceptions with their paragraphs.

**Example.** Start Flatwing on your machine as the [README](../README.md#run-it-on-your-machine) says and put these lines into the page above:

```js
const SITE = "http://localhost:8080/sites/flatwing";
const READ = "rent_check";
const ARGS = { address: "Karl-Marx-Allee 90, 10243 Berlin", area: 60, cold_rent: 700, built: 1955 };
```

The year 1955 is our example, not a fact about this house. The answer, cut:

```
{
  "ok": true,
  "address": "Karl-Marx-Allee 90, 10243 Friedrichshain",
  ...
  "say": [
    "The asked rent is 145 € a month above the top of the official range.",
    "The official range for this flat is 354 to 555 € a month, with 425 € in the middle.",
    "The asked cold rent is 700 € a month for 60 m².",
    "It is 275 € above the middle.",
    "The 10 percent rule would allow 389 to 611 € a month: every value inside the range can be the comparison rent.",
    "The asked rent is 89 to 311 € above that.",
    "Source: Berliner Mietspiegel 2026, data of 1 September 2025."
  ],
  "location": { "wohnlage": "mittel", "part": "Ost" },
  "missing": [],
  ...
  "last": "A reason to ask, never legal advice or a verdict."
}
```

Without `built`, the range for the same flat is 318 to 755 € and `missing` names the year built.

### The city's facts of an address

A site that asks for them today: the demo company Lindenhof Homes, in `sites/lindenhof/city-ask.js` (what is asked and what is kept of the answer) and `city-part.js` (the consent card and the answer on the page). The visitor types the address there. The page checks Flatwing's manifest, sends only that address after the visitor's yes, cuts each text, shows it as text and never as markup, and says whose words they are.

The same address as above:

```js
const READ = "address_facts";
const ARGS = { address: "Karl-Marx-Allee 90, 10243 Berlin" };
```

```
{
  "ok": true,
  "address": "Karl-Marx-Allee 90, 10243 Friedrichshain",
  "noise": {
    "value": {
      ...
      "street": { "db": 62, "points": 18, "calculated": true, "road": { "name": "Karl-Marx-Allee", "metres": 25 }, "faces": "N" },
      "yard": { "db": 40, "points": 13, "calculated": false, "road": null, "faces": "S" }
    },
    "means": "outside the wall, traffic only, the average from 22:00 to 6:00",
    "source": "City of Berlin, layer ua_stratlaerm_2022:aa_fp_gesamt2022 with alkis_gebaeude:gebaeude, calculated from 2022 traffic, https://gdi.berlin.de/services/wfs",
    "date": "2022"
  },
  ...
}
```

On 25 December 2026 the public address https://flatwing.pages.dev still served an older build without `rent_check`. When this build is there, use that address as `SITE`.
