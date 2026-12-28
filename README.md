# Flatwing

Flatwing helps people who look for a flat in Berlin: you give it an address or a listing, it shows what the city's open data says about the house, and it asks the owner's side for what only the owner knows.

**Live: https://flatwing.pages.dev**

The other sites of this project:

- [Answer cards](https://answers-8o0.pages.dev): an owner without a website answers fixed questions once and gets a code to share.
- [Berlin landlords desk (unofficial)](https://landlords-desk.pages.dev): what the six city-owned housing companies say on their own pages, and whether an address is one of theirs.
- [Lindenhof Homes](https://lindenhof-2zx.pages.dev): an invented property manager with its own agent, for the demo.
- [Spree Heat](https://spree-heat.pages.dev): an invented heat supplier with its own agent, for the demo.

![Flatwing with the address Karl-Marx-Allee 90 open at night. The panel on the left says 40 dB outside the yard wall and 62 dB outside the street wall, with the city's 2022 noise map as the source. On the right the house stands in 3D among its neighbours, with a bar for each noise point along its walls.](docs/flatwing.png)

## Try it in two minutes

1. **Watch it.** Press "Show me in 30 seconds". The page plays six scenes with recorded answers. It asks nobody and calls no model.
2. **Type an address.** For example `Karl-Marx-Allee 90`. The house opens in 3D. Press the noise tile: each wall has its own figure, with its source and date.
3. **Check a rent.** Copy these lines into the box at the bottom, then press "Rent, official range". The listing is made up.

       Example, not a real offer
       Karl-Marx-Allee 90, 10243 Berlin
       Kaltmiete: 700 €
       Wohnfläche: 60 m²
       Zimmer: 2
       Anbieter: degewo
       Kontakt: https://www.degewo.example/kontakt

   You see the official range in euros a month, and why it is a range: the city knows the year built only for the whole block.
4. **Ask the landlords desk.** On the same flat press "Really on offer?", then "Check this address with the landlords desk". Read the card and press "Send it". The desk says that this address is not on the company's pages it read. That is a reason to ask, not a verdict.
5. **Ask the demo company.** Press the wings to go back to the start and open the sample "Kreuzberg". Press "Pets allowed?", then "Send it". Lindenhof Homes answers from its own site.

None of these steps needs a key or an account.

## Try it as the owner

Answer for a sample flat as its owner would, then see your answer arrive in Flatwing.

1. On the start screen press "Try it as the owner", or open the [trial form](https://answers-8o0.pages.dev/#trial=WS-103). It is for the sample flat WS-103 in Marzahn.
2. Tap your answers, such as "Heating works: No", agree and make the trial card. It ends after one day.
3. Press "Back to Flatwing and ask". The sample flat opens with your card's code. Nothing is sent before you press "Send it".
4. Press "Send it". Your answer stands there as "trial card, not a real owner". With "Heating works: No" the flat moves to the last place. Undo takes it back.

**What is live today.** Since 27 December 2026 the addresses above serve commit `76d3cce` of this code. The steps were last checked on 25 December, on a local copy of the code of that day.

## Who asks whom

Every question to another site or to GUTHMANN needs your yes on a card first. The card names the site and says what is sent. "Do not send", or "Decline" on the card of a linked site, sends nothing.

| Who asks | Whom | What is sent |
|---|---|---|
| Flatwing | Lindenhof Homes (demo) | flat numbers |
| Flatwing's assistant | Lindenhof Homes (demo) or the Ankommen registration guide | the words of one free question, shown whole on the card |
| Flatwing | Answer cards | the card's code and the listing number |
| Flatwing | Landlords desk | a company name, and the address to check if there is one |
| Flatwing | [Ankommen registration guide](https://ankommen-registration.pages.dev), by another team | the step, your kind of citizenship and what you do |
| Flatwing | GUTHMANN, a public source with an MCP server | only the district. Your own browser asks |
| Lindenhof Homes (demo) | Flatwing, for `address_facts` | the address that the visitor typed, nothing else about the visitor |

What each site lets any other agent site read, through its bridge:

| Site | Its agents | Shared reads |
|---|---|---|
| Flatwing | `flatwing_guide`, with `rent_checker`, `listing_reader`, `other_sites` and `market_rents` | `address_facts`, `rent_check` |
| Lindenhof Homes | `lindenhof_assistant` | `check_unit` |
| Answer cards | `answers_assistant` | `check_unit`, only with the code and the listing number |
| Landlords desk | `landlords_desk_assistant` | `get_landlord_facts`, `check_contact` |
| Spree Heat | `spree_heat_assistant` | `building_status` |

- The shared reads change nothing and give out nothing about a visitor of Flatwing.
- Flatwing asks only the sites in `sites/flatwing/data/directory.json`, whatever a listing says.
- The agent `market_rents` can use GUTHMANN's server only with your own AI key.
- Answers travel in both directions. On the page of Lindenhof Homes, "Check a Berlin address with Flatwing" takes a street and number that you type and asks Flatwing for `address_facts` after your yes. Its assistant can do the same with an address from your own words. The flats there are invented and have no address.
- Flatwing does not ask Spree Heat yet.
- **No card for the city's data:** when you look up an address, your browser asks the city's servers and the timetable service for it at once. A question to the free assistant goes to an AI model on Cloudflare through our relay, with the facts of your flats. The page says so at the box.

How to call these reads from your own site: [docs/TOOLS.md](docs/TOOLS.md).

## Linked sites

For a free question that the fixed reads above cannot answer, the assistant of Flatwing can call the agent network of another site. The networks stand in the tools of the agent `other_sites` in [sites/flatwing/flatwing.hocon](sites/flatwing/flatwing.hocon), the way the challenge kit links sites.

| Site | Its network | What it can know |
|---|---|---|
| Lindenhof Homes (demo, an invented company) | https://lindenhof-2zx.pages.dev/lindenhof_homes | what its read `check_unit` says about its flats |
| Ankommen registration guide, by another team | https://ankommen-registration.pages.dev/registration_desk | the public requirements for registering an address |

- **Your yes first.** A card names the site, shows the exact question and says what stays here. It has no "Always allow". Before your yes nothing of that site is fetched.
- **What leaves:** only the question. The page's code holds it back where it is over 300 characters, or holds a number of three digits or more (the open flat's own reference, address and postcode pass), an "@", or the name, street or reference of another of your flats. It reads nothing else, so read the question on the card. After a held question no other site is tried for that message.
- **Where it runs:** the other site's agent runs in your browser, on the same AI model as Flatwing's assistant.
- **What comes back** is shown as that site's words, with the date and time they arrived. Flatwing's model reads them as a quote, nothing is changed or sent after them in that answer, and the ranking never moves because of them.
- One question calls one site once. A site that does not answer within 45 seconds is named, and the answer goes on without it.
- The buttons and the fixed questions do not use this: they ask by the shared reads, without an AI model.

## What is real, what is a public source, what is a demo

**Real**

- The city's open data, from Berlin's geodata server `gdi.berlin.de`:

  | What | Layer | Date |
  |---|---|---|
  | Night noise at the walls | `ua_stratlaerm_2022` | 2022 |
  | Houses and floors | `alkis_gebaeude` | the day it is read |
  | Addresses | `adressen_berlin` | the day it is read; the list of street names is of 25 December 2026 |
  | School catchment | `schulen` | school year 2026/27 |
  | Kitas | `kita` | not known, and the page says so |
  | Parks | `gruenanlagen` | the day it is read |
  | Location class for the rent | `wohnlagenadr2026` | 2026 |
  | Years built, by block | `ua_gebaeudealter` | 31 December 2015 |
  | Main heating of the block | `waermeplanung` | not known |

- The police figures by area: Police Berlin, Kriminalitätsatlas, year 2025.
- The sun hours are our own calculation from the city's houses.
- The table of the Berliner Mietspiegel 2026: data of 1 September 2025, in force since 28 May 2026.
- The answer cards: a real card holds what a person entered. Nobody checked it, and the page says so.
- The landlords desk: each statement has a link to the company's page and the date 25 December 2026. Automated readers read the pages. No company has confirmed a line.

**Public source**

- GUTHMANN: asking rents by district, read when you ask.
- OpenStreetMap: shops of 24 December 2026, bars and cobbled streets of 25 December 2026.
- The VBB timetable, read through `v6.bvg.transport.rest` when you look up an address.
- The window study for the noise in the room: [Locher et al. 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC5800248). That figure is an estimate.

**Demo**

- Lindenhof Homes and Spree Heat are invented companies.
- The three sample flats, their listings and rents are invented. The city figures of their houses are real.
- Trial cards are not from a real owner. They end after one day.
- The tour shows city answers recorded on 25 December 2026, an invented rent and a recorded answer of the demo company.

## What it does not do yet

Your flats stay on this device. Moving them from phone to computer is the next step.

- **Berlin only.**
- **It opens no listing portal**, such as ImmoScout24 or Kleinanzeigen. You copy the text of the listing and paste it.
- **Floor plans:** a scan or a screenshot works best. We do not claim that photos taken with a phone work.
- **Night noise:** the city did not calculate most side streets. In our check of 30 random addresses, 28 had no calculated road in front ([the check](docs/agent/NIGHT_CHECK.md)). The page then says "not calculated", never "quiet".
- **Rent and warning signs** are a reason to ask, never legal advice or a verdict. Flatwing cannot know whether a flat is really on offer.
- **The free AI model has a small amount a day.** By our own estimate it is about 26 questions a day for one connection ([how we worked it out](docs/agent/MODEL_BUDGET.md)). When it is used up the page says so, and everything with a button still works.

## Run it on your machine

You need Node.js 22 or newer, and the challenge kit [agentic-web](https://github.com/cognizant-ai-labs/agentic-web) next to this folder, at commit `1dea725`. All commands start from the root of this repository.

    npm ci --prefix sites/flatwing
    npm ci --prefix packages/plan-reader
    node sites/flatwing/copy-three.mjs
    node sites/flatwing/copy-plan-reader.mjs
    node sites/flatwing/copy-readers.mjs
    node sites/flatwing/copy-runtime.mjs ../agentic-web
    node ../agentic-web/skills/agentify-website/scripts/serve_site.mjs . --port 8080

Then open http://localhost:8080/sites/flatwing/ . There the page asks the demo company on your machine too, so start it in a second terminal:

    node sites/lindenhof/copy-runtime.mjs ../agentic-web
    node ../agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/lindenhof --port 8081

"Try it as the owner" needs the answer card site on port 8791: [HANDOFF.md](HANDOFF.md) says how a local page finds the other sites.

All tests:

    node --test "sites/**/*.test.mjs" "packages/*/tests/*.test.mjs"

How to deploy, and which keys exist: [HANDOFF.md](HANDOFF.md). What is still open: [PARKED.md](PARKED.md).

## Licence and credits

- Our code and texts are under the MIT licence, see [LICENSE](LICENSE).
- The picture `p2.jpg` keeps its own licence. `prototype/p2.jpg` and `sites/flatwing/tests/fixtures/plans/p2.jpg`: "Grundriss Plattenbau P2" by Martin Püschel, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Grundriss_Plattenbau_P2.JPG), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Changed: enlarged from 651 x 510 to 977 x 766 pixels and saved again.
- Data: City of Berlin, Datenlizenz Deutschland Zero 2.0. Shops, bars and cobbled streets: © OpenStreetMap contributors, ODbL 1.0. Timetable: VBB.
