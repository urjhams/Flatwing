# Evidence for checkpoint 0

| File | What it is |
|---|---|
| `public-proof.txt` | The run of `spike/q1/prove.mjs` against the three public spike sites: questions 1, 4 and 5 |
| `check-site.txt` | The output of the challenge's official check for each public site |
| `held-out-1.json`, `held-out-2.json` | Two sets of 60 honest and 50 dishonest invented texts that the builder of `fit.js` never saw. Run 1: 0 of 60 honest texts with a hard sign, 38 of 50 dishonest texts caught. Run 2, after one repair, on new texts: 0 of 60 and 41 of 50. Both sets are seen now and prove nothing about later versions |

The model test of question 2 is in `spike/model/results-*.json`.

The mutation drills ran in scratch copies and left no file, so their counts are not claimed here. What they found unpinned became tests under "Pins after review" in `sites/flatwing/tests/`.
