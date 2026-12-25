# The sites Flatwing may ask

`directory.json` is the one list of sites that Flatwing asks. A site that is not in it is never asked, whatever a listing, a reply or a typed line says. Quân approves every line. No agent adds a company.

## Add a landlord

1. Look at the landlord's site yourself. Its agent must share the read `check_unit` as `docs/agent/CONTRACTS.md` describes it.
2. Add one line:

       { "name": "Name of the company", "kind": "landlord", "domain": "company.example", "page": "https://agent.company.example/network_name", "source": "where you found it", "checked_by": "Quân", "date": "2026-12-25" }

3. Run `node sites/flatwing/scripts/build_directory.mjs` from the root of the repository. It writes the address into `_headers`, `agent-manifest.json` and `links.json`. The tests and the deploy check stop when this step was forgotten.
4. Deploy the page.

## The fields

| Field | What it says |
|---|---|
| `name` | The name on the consent card. A listing that names it belongs to this landlord |
| `kind` | `landlord`, `answers` (the answer cards), `guide` (what a move needs) or `desk` (our landlords desk). Only a landlord can be the owner of a flat |
| `domain` | The company's domain, without https |
| `page` | The address of the site's agent network: the site's folder, then the network's name. It must be https and on `domain` or a subdomain, unless `demo` is true. Without it the company is listed but cannot be asked |
| `source`, `checked_by`, `date` | Where the line comes from, who checked it and when. The consent card shows all three |
| `demo` | true for an invented company. The consent card says so |
| `local` | Its address on this machine, for tests |
| `public` | false while the site is not public. Then it is not asked, and the build step leaves its address out |

The landlords desk is marked `"public": false`. When it is deployed, correct its `page` and `domain`, change its `source`, take `"public": false` away and run the build step.
