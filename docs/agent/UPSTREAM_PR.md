Prepared, not opened. Quân approves and opens it.

# Pull request for cognizant-ai-labs/agentic-web

It adds five rows at the end of the table in `docs/agentic_websites.md`. The columns are the ones of the kit's file at commit `1dea725`: URL, Name, Description, DevPost Team, Agent URL. As in the other rows, the Agent URL is the site's network file.

## Before opening

- [ ] Put the DevPost team's name in place of "TEAM NAME (Quân fills this in)", five times.
- [ ] Deploy the build that the Flatwing row describes. On 25 December 2026 https://flatwing.pages.dev served an older one without the rent check.
- [ ] Deploy the answer cards with pull request 19 of our repository, or take the words about the card page out of that row.
- [ ] Open the five Agent URLs and the five manifests below in a browser. They were checked in the repository, not on the public addresses.
- [ ] Decide whether the two invented companies get rows of their own. If not, delete the last two rows and change "five" in the text.
- [ ] Look at the end of the table again: other teams add rows every day.

## Title

Add Flatwing, its answer cards, the Berlin landlords desk and two demo companies

## Body

This adds five rows to the list of agentic websites. All five sites are by one team and are static pages with the kit's runtime.

- **Flatwing** helps people look for a flat in Berlin. It shows the city's open data for an address and asks other sites after a consent card. It shares two reads: `address_facts` and `rent_check`.
- **Flatwing answer cards** is for owners without a website. It shares one read, `check_unit`, for whoever has a card's code and listing number.
- **Berlin landlords desk (unofficial)** says what six city-owned housing companies state on their own pages. It is not run by them. It shares two reads: `get_landlord_facts` and `check_contact`.
- **Lindenhof Homes** and **Spree Heat** are invented companies for the demo, and their rows say so. They share `check_unit` and `building_status`.

All shared actions are reads. Flatwing asks Lindenhof Homes, the answer cards and the landlords desk, and also the Ankommen registration guide, which is on the list already. It does not ask Spree Heat yet.

Only `docs/agentic_websites.md` changes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## Rows

```
|https://flatwing.pages.dev/|Flatwing| Helps people look for a flat in Berlin: shows the city's open data for an address, puts a rent beside the official table and asks the owner's site after a consent card. A reason to ask, never a verdict. Callable by peers: its bridge shares two reads.| TEAM NAME (Quân fills this in) | [Link](https://flatwing.pages.dev/flatwing.network.json) |
|https://answers-8o0.pages.dev/|Flatwing answer cards| An owner without a website answers fixed questions about a flat and gets a code; people read the card on a page, agents through one shared read that needs the code and the listing number. The answers are claims, not checked.| TEAM NAME (Quân fills this in) | [Link](https://answers-8o0.pages.dev/flatwing_answers.network.json) |
|https://landlords-desk.pages.dev/|Berlin landlords desk (unofficial)| Says what Berlin's six city-owned housing companies state on their own pages, with source and date, and whether a domain, e-mail address or link is one of theirs. Not run by the companies. Callable by peers: its bridge shares two reads.| TEAM NAME (Quân fills this in) | [Link](https://landlords-desk.pages.dev/landlords_desk.network.json) |
|https://lindenhof-2zx.pages.dev/|Lindenhof Homes (demo)| An invented property manager for the Flatwing demo: says whether it manages a flat number, with floor, pet rule and viewing times, all sample data. Callable by peers: its bridge shares one read.| TEAM NAME (Quân fills this in) | [Link](https://lindenhof-2zx.pages.dev/lindenhof_homes.network.json) |
|https://spree-heat.pages.dev/|Spree Heat (demo)| An invented heat supplier for the Flatwing demo: says whether the heating runs in a building, by its building code, all sample data. Callable by peers: its bridge shares one read.| TEAM NAME (Quân fills this in) | [Link](https://spree-heat.pages.dev/spree_heat.network.json) |
```

## Where each file lies in what we deploy

`scripts/deploy/site.sh <site> --stage-only` was run for the first four, and both files are at the root of the staged folder.

| Site | Agent manifest | Network file | In the repository |
|---|---|---|---|
| Flatwing | https://flatwing.pages.dev/agent-manifest.json | `flatwing.network.json` | `sites/flatwing/` |
| Answer cards | https://answers-8o0.pages.dev/agent-manifest.json | `flatwing_answers.network.json` | `sites/answers/public/` |
| Lindenhof Homes | https://lindenhof-2zx.pages.dev/agent-manifest.json | `lindenhof_homes.network.json` | `sites/lindenhof/` |
| Spree Heat | https://spree-heat.pages.dev/agent-manifest.json | `spree_heat.network.json` | `sites/spree-heat/` |
| Landlords desk | https://landlords-desk.pages.dev/agent-manifest.json | `landlords_desk.network.json` | `sites/landlords-desk/` on the branch `plan/landlords-desk` (pull request 18). The deploy script does not know this site yet |
