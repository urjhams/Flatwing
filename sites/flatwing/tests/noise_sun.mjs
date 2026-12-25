// The cases of parts N and S (D-018 to D-021): real answers of the city from 25 December 2026, cut down to what the figures
// of one house need, in fixtures/noise_sun/*.json as { address, shows, at, answers, expected }.
//   answers.gebaeude  the buildings, for the noise and for the sun; aa_fp_gesamt2022  the facade points; roads  the lines of the
//   four road layers, or null when that request fails
//   expected.noise    what nightNoise() gives; expected.sun  the value of sunHours() for each floor, "unknown" without one
import { readFileSync } from "node:fs";
import { sift } from "../js/world/near.js";

export const readCase = (name) => JSON.parse(readFileSync(new URL(`./fixtures/noise_sun/${name}.json`, import.meta.url), "utf8"));

/** An invented night figure whose street the city calculated: the yard's and the street's dB, as nightNoise() gives the value. */
export const bySide = (yard, street) => ({ quiet: Math.min(yard, street), loud: Math.max(yard, street), points: 2,
  street: { db: street, points: 1, calculated: true, road: { name: "Sample road", metres: 15 }, faces: "S" }, yard: { db: yard, points: 1, calculated: false, road: null, faces: "N" } });

/** The network of a case: `get` for js/berlin.js. The requests are written down in `asked`, when given. */
export const cityOf = ({ answers }, asked = []) => async (url) => {
  const text = decodeURIComponent(url);
  asked.push(text);
  const features = answers[text.includes("dc_sonstigestr2022") ? "roads" : /typeNames=[^&:]+:([^&]+)/.exec(text)?.[1]];
  if (features === null) throw new Error("down");
  return { features: features ?? [] };
};

/** What the page keeps of the register for a case: { house, ring } of flat.city, for sunOf() and the 3D. */
export function registerOf({ at, answers }) {
  const found = {}, figure = (value) => ({ value, source: "Berlin city register of buildings (ALKIS, field aog)", date: "2026-12-25" });
  for (const step of sift(answers.gebaeude, at, found)) step();
  return { house: figure(found), ring: figure([]) }; // the houses further out are in the first answer already
}
