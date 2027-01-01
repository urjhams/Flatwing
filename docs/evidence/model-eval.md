# The eval of the second reader

Date: 2027-01-01. Commit: 6ab72672. 15 invented listings, 3 runs each. Made by `eval/reader/run.mjs`.
Cells with three figures are right / missing / wrong, summed over the runs. "Page" is what the visitor gets: rules and checked model together, answers over 6 s left out, "not sure" counted as missing.

| Candidate | Model | Model alone, before checks | Model alone, after checks | Page | Page, 5 held apart | Quotes not verbatim | Middle s | Slowest s | USD per listing | Failed calls | Note |
|---|---|---|---|---|---|---|---|---|---|---|---|
| rules only | - | - | - | 351 / 33 / 9 | 135 / 0 / 0 | - | - | - | - | - |  |
| Gemma 4 (today's) | @cf/google/gemma-4-26b-a4b-it | 335 / 58 / 3 | 335 / 58 / 0 | 384 / 9 / 0 | 135 / 0 / 0 | 0 | 1.7 | 4.5 | 0.000124 | 2 of 45 |  |
| Llama 4 Scout (vision) | @cf/meta/llama-4-scout-17b-16e-instruct | 389 / 4 / 0 | 365 / 28 / 0 | 378 / 12 / 3 | 135 / 0 / 0 | 18 | 2.7 | 8.3 | 0.000307 | 0 of 45 |  |
| Qwen 3.8 flash | alibaba/qwen3.8-flash | - | - | - | - | - | - | - | - | - | not run: no key yet |

The Workers AI models were asked through the relay's task "read a listing", run on this machine, as a page asks it: an answer is cut at 700 tokens, and a model that takes over 5 seconds counts as a failed call.

## Choice rule (written before any run)

A candidate counts only if it ran completely and gave no wrong value after the checks. Of those: the most right values on the page; then a middle answer time of at most 6 seconds; then the price. If rules only has as many right values, the model is left out.

## Choice

Gemma 4 (today's) (@cf/google/gemma-4-26b-a4b-it): no wrong value after the checks, 384 right on the page against 351 with rules only.
