# Invented listings

Everything here is invented: the flats, the texts, the prices and the company "Lindenhof Homes". `ws-102.txt` is the sample flat in Karlshorst, `invented.json` holds 20 listings, 10 of them honest.

## corpus.json

All texts are invented: no real person, listing or message. They were written by reviewers of `js/fit.js` and are merged here without exact duplicates.

- `honest`: a careful reader finds nothing to hold back money or an ID copy for. No hard sign, ever.
- `checks`: what a dishonest text should raise. Items with only soft checks (`abroad`, `leave_portal`, `pressure`) are not counted for "caught", and may not get a hard sign.
- `clear`: one clause itself asks or states the price, names the thing and ties it to before a viewing (for a key: sent instead of a handover). A "before ..." clause belongs to its main clause. A condition of the kind "as soon as we have it, you can view" is not counted as clear. In doubt it is false.
- `clearChecks`: given when a text has several hard checks and only some are clear.
