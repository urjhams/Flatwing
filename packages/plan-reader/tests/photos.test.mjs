import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import jpeg from "jpeg-js";
import { readPng } from "./png.mjs";
import { toFlat } from "../to_flat.js";
import { flatten } from "../flatten.js";

// Five own drawings and three simulated photos of each: folded paper with the shadow of a hand, curled paper, a computer screen.
const at = (p) => new URL(`../fixtures/${p}`, import.meta.url), json = (p) => JSON.parse(readFileSync(at(p), "utf8"));
const plans = json("plans/truth.json"), photos = json("photos/photos.json");
/** Share of the flat's area whose rooms were found, each within 12 percent (or 0.8 m² for small rooms). */
const share = (want, flat) => { const left = flat ? flat.rooms.map((r) => r.m2) : []; let ok = 0; for (const v of want) { const i = left.findIndex((g) => Math.abs(g - v) <= Math.max(0.8, v * 0.12)); if (i >= 0) { ok += v; left.splice(i, 1); } } return ok / want.reduce((a, b) => a + b); };

for (const [name, plan] of Object.entries(plans)) test(`drawing ${name}`, () => assert.ok(share(plan.rooms, toFlat(readPng(at(`plans/${name}.png`)), plan.size)) > 0.999));

const score = Object.entries(photos).map(([name, p]) => ({ name, kind: p.kind, share: share(plans[p.plan].rooms, toFlat(flatten(jpeg.decode(readFileSync(at(`photos/${name}.jpg`)), { useTArray: true }), p.corners), plans[p.plan].size)) }));
test("at least 13 of 15 photos reach 75 percent of the area", () => { const good = score.filter((s) => s.share >= 0.75); assert.ok(good.length >= 13, JSON.stringify(score)); });
test("every flat sheet does, folded or on a screen", () => assert.ok(score.filter((s) => s.kind !== "curl").every((s) => s.share >= 0.75), JSON.stringify(score)));
