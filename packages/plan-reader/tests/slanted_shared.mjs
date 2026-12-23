// What the slanted*.test.mjs files share.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import jpeg from "jpeg-js";
import * as math from "../ui/plan_math.js";

export const at = (p) => new URL(`../fixtures/${p}`, import.meta.url), json = (p) => JSON.parse(readFileSync(at(p), "utf8"));
export const plans = json("plans/truth.json"), photos = json("photos/photos.json");
export const photoOf = (name) => jpeg.decode(readFileSync(at(`photos/${name}.jpg`)), { useTArray: true });
export const isSlanted = (image) => { assert.equal(typeof math.isSlanted, "function", "isSlanted() in ui/plan_math.js is not built"); return math.isSlanted(image); };
