# eval/reader: which model reads a listing

```
node --env-file=<path to .env.local> eval/reader/run.mjs          # writes docs/evidence/model-eval.md
node --env-file=<path to .env.local> eval/reader/run.mjs --list   # Otari's chat models with prices, no model call
node --env-file=<path to .env.local> eval/reader/mine.mjs <file.pdf> ...   # your own PDFs, field names and values only
node --test eval/reader/harness.test.mjs                          # no network
```

- **Data:** 15 invented listings, `data/` and `held/`, each with its expected values. A value that is not expected counts as wrong. The five prints also hold the raw word list in the order of a portal's file.
- **Kept apart:** print-2, print-5, pasted-3, sheet-2 and private-2 are in `held/`. Nobody looks at them while the prompt changes. The evidence file counts them in a column of their own.
- **Candidates:** `candidates.mjs`. Keys: `OTARI_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`. A provider without a key is not run.
- **Prompt, lines sent, checks, merge:** `sites/flatwing/js/listing/read/second_reader.js` (part B). While it is missing, `stand_in.mjs` serves the tests and no model is asked.
- **Choice rule:** `RULE` in `run.mjs`, written before any run. "Wrong after the checks" counts the model's own values; a wrong value of the rules shows in the "Page" column.
- **Money:** `spend.json` holds the running sum. A call is not made when its worst case would pass 80% of 1 USD on Otari, or of 4,000 neurons of Workers AI in a day. HTTP 401, 402, 403 or 429 stops that provider.

## The module of part B

```
linesToSend(text) -> string            messagesOf(lines) -> [{ role, content }]
readAnswer(content) -> { field: { value, quote } }
checkModel(claims, text) -> the claims that hold (may be async)
merge(ruleFacts, ruleUnsure, checked) -> { field: { value, by: "rules" | "model" | "both" } or { values: [..], by: "not sure" } }
```

Fields: `rent service heat warm size rooms floor floors year ready address` (`ready` as YYYY-MM-DD, the others as numbers).
