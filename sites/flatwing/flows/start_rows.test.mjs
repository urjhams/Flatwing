// The rows of the start page's box, pure (rows.js, store.js found()).
import test from "node:test";
import assert from "node:assert/strict";
import { createState, found } from "../js/ui/store.js";
import { putInBox, search } from "../js/ui/rows.js";
import { LISTING, PORTAL_LINK } from "./bh_26_page.mjs";

const add = (...texts) => texts.reduce((state, text) => putInBox(state, text, { directory: [] }), createState());

test("the register refuses the second bare address first: the first still opens (BH-271)", async () => {
  const flown = await search(add("Karl-Marx-Allee 90, 10243 Berlin", "Nirgendweg 999, 10243 Berlin"));
  const second = flown.flats.find((f) => f.name.startsWith("Nirgendweg"));
  const refused = found(flown, second.id, []);
  assert.equal(refused.waiting, flown.flying);
  const match = { id: "a1", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", district: "Friedrichshain", area: "025001", at: [394000, 5819000], lonLat: [13.44, 52.52] };
  assert.equal(found(refused, flown.flying, [match]).at, flown.flying);
});

test("a listing that starts with a portal link is a listing, not the portal's row (BH-270)", () => {
  const [row] = add(`${PORTAL_LINK}\n${LISTING}`).rows;
  assert.equal(row.opens, true, row.line);
});

test("the same text with other white space is one row (BH-270)", () => {
  assert.equal(add(LISTING, `  ${LISTING.replaceAll("\n", " \n ")}  `).rows.length, 1);
});

test("a row that Search cannot open stays, with a new line that says why (BH-271)", async () => {
  const state = add(LISTING);
  // a row that read well alone, and that the page as it is then refuses
  const after = await search({ ...state, rows: [{ ...state.rows[0], text: "nice sunny home" }] });
  const [row] = after.rows;
  assert.equal(row.opens, false);
  assert.notEqual(row.line, state.rows[0].line);
});
