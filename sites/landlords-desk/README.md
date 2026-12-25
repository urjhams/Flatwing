# Berlin landlords desk (unofficial)

A small static site about Berlin's six city-owned housing companies: degewo, GESOBAU, Gewobag, HOWOGE, STADT UND LAND and WBM. For each one it shows what its own public pages say: official domains, flat search, contact, commission, money before a viewing, warnings, how to apply, and what we found no statement for. It also checks whether a domain, e-mail address or link is one of theirs.

## What it is not

- Not run by the city or by any of the companies. No company has confirmed a line of it.
- It cannot know whether a flat exists or is free.
- Not legal advice.
- Not a fraud detector. A domain that is not listed is a reason to ask, not a verdict. A listed domain does not show that a message is real.
- No logos and no copied listings. Our own words, and at most one short quote per company.

The pages were read on 25 December 2026 by an automated reader with a tool that condenses pages. A second automated reader then compared every statement with its source page the same day, and 11 statements were corrected (`second_read` in the data file). Both readers used a tool that condenses pages, so a quote was not compared letter by letter. Where two sources differ, both are kept side by side in `worth_knowing`. Open a source before you rely on its exact wording.

## Correct or add a fact

Everything is in `data/landlords.json`. One fact is one line of data with its `source` (a page on one of that company's own listed hosts, or for `shared_portal` a page of inberlinwohnen.de) and the `date` you read it. Write our own words. If a company's site says nothing on a point, add it to `not_found` and fill nothing in from another company. The tests refuse a claim without a source or date. When you read the pages again, change the date in the file and on the page together.

## For agents

The bridge (`bridge/action-bridge.html`) shares two reads with every origin: `get_landlord_facts({ company })` and `check_contact({ company?, value })`. Their answers are in `docs/agent/CONTRACTS.md`, section "Landlords desk". `check_contact` reads a value only when the whole of it is a bare host, one e-mail address (`mailto:` in front is fine, a subject behind it is not) or one link with no `@` in it, with `http://` or `https://` in front or without (`www.degewo.de/immosuche`). Anything else, and anything over 300 characters, is `unreadable`.

## Run

    node --test tests/*.test.mjs                        # from this folder
    node copy-runtime.mjs [path to the kit]             # copies the kit's runtime in, never committed
    node <kit>/skills/agentify-website/scripts/serve_site.mjs . --port 8080

After a change to `landlords_desk.hocon` or `agent-manifest.json`, rebuild with the kit's `build_network.mjs`. Do not edit the generated files.
