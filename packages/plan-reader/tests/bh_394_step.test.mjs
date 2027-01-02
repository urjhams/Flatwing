// The plan step with a reader of sales sheets handed in (BH-394): the names and the printed areas reach the page. The real
// reader on the invented sheet, the drawn words as the OCR's stand-in, and just enough of a browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readSheet } from "../sheet/read_sheet.js";
import { mountPlanStep } from "../ui/plan_step.js";
import { fakeBrowser } from "./fake_dom.mjs";
import { readPng } from "./png.mjs";

const at = (name) => new URL("print/" + name, import.meta.url);
const WORDS = JSON.parse(readFileSync(at("words.json"), "utf8")).sales_sheet;
const ocr = async (image, box) => WORDS.words.filter((w) => !box || (w.box[0] >= box[0] && w.box[1] >= box[1] && w.box[2] <= box[2] && w.box[3] <= box[3]));

test("BH-394 the plan step reads a sales sheet: names through the numbers, printed areas beside the measured ones, the floor", { timeout: 60_000 }, async () => {
  const picture = readPng(at("sales_sheet.png").pathname), body = fakeBrowser(picture), told = [];
  const step = mountPlanStep(body, { size: WORDS.total, onFlat: (flat) => told.push(flat), sheet: (image, { size }) => readSheet(image, { ocr, listedSize: size }) });
  await step.load(new Blob(["a picture"]), { kind: "scan" });
  await body.all().find((e) => e.tagName === "button" && e.textContent === "Read the plan").fire("click");
  const flat = told.at(-1);
  assert.equal(flat.source, "sheet");
  assert.deepEqual(flat.rooms.map((r) => r.name.split(" and ").sort().join("+")).sort(), ["Bad", "Flur+Küche", "Schlafen", "Wohnen"]);
  assert.ok(flat.rooms.every((r) => r.printed > 0 && typeof r.sure === "boolean"));
  assert.equal(flat.sheetFloor, 3);
  assert.match(body.textContent, /from the table on the sheet/);
  step.destroy();
});
