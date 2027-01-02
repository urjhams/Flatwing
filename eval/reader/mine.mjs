// For the builder alone, on his own PDFs:
//   node --env-file=<.env.local> eval/reader/mine.mjs [--model <model id> | --model rules] <file.pdf> ...
// Prints only field names, values, who found them and the seconds. Sends nothing but what part B's module sends.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { readPdf } from "../../packages/plan-reader/pdf/read_pdf.js";
import { OTHER_FLATS } from "../../sites/flatwing/js/read_input.js";
import { readFlatFile } from "../../sites/flatwing/js/ui/read_file.js";
import { CANDIDATES } from "./candidates.mjs";
import { call, FIELDS, hasKey, otariModels, otariPicks, partB, SLOW_MS, spender } from "./run.mjs";

const MOST_OUTPUT = 1200;

export async function mine(paths, { module, candidate, ask = call, spend, print = console.log }) {
  for (const [i, path] of paths.entries()) {
    const start = performance.now();
    try {
      const got = await readFlatFile(new File([await readFile(path)], "file.pdf", { type: "application/pdf" }),
        { readPdf: (bytes) => readPdf(bytes, { ends: OTHER_FLATS }) });
      let checked = {}, note = "";
      if (candidate && got.text) {
        const messages = module.messagesOf(module.linesToSend(got.text)), worst = JSON.stringify(messages).length;
        if (!spend.fits(candidate, worst, MOST_OUTPUT)) note = "model not asked: spend limit";
        else try {
          const asked = performance.now(), answer = await ask(candidate, messages);
          spend.add(candidate, answer.input ?? worst, answer.output ?? MOST_OUTPUT);
          if (performance.now() - asked <= SLOW_MS) checked = await module.checkModel(module.readAnswer(answer.content), got.text);
          else note = "model too slow";
        } catch (error) {
          note = "model failed" + (error.status ? ": HTTP " + error.status : "");
        }
      }
      const page = await module.merge(got.facts, got.unsure, checked);
      print(`file ${i + 1}: ${((performance.now() - start) / 1000).toFixed(1)} s${note ? ", " + note : ""}`);
      for (const name of FIELDS) {
        const f = page[name];
        if (f) print(`  ${name}: ${f.by === "not sure" ? f.values.join(" | ") : f.value} (${f.by})`);
      }
    } catch {
      print(`file ${i + 1}: could not be read`); // no message: it could quote the file or its name
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), at = args.indexOf("--model");
  const id = at >= 0 ? args.splice(at, 2)[1] : CANDIDATES[0].model;
  const module = await partB();
  // only the candidates named in candidates.mjs; Otari's price is read from its list
  let candidate = CANDIDATES.find((c) => c.model === id);
  if (candidate?.provider === "otari" && hasKey("otari")) {
    candidate = otariPicks(await otariModels(), [candidate])[0];
    if (!candidate.usdPerM) candidate = undefined;
  }
  if (id !== "rules" && (module.STAND_IN || !candidate || !hasKey(candidate.provider, candidate.model))) {
    console.log("rules only: " + (module.STAND_IN ? "part B's module is not there" : "no key or no price for this model"));
    candidate = undefined;
  }
  await mine(args, { module, candidate: id === "rules" ? undefined : candidate, spend: spender() });
}
