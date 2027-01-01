// The camera goes from claim to claim while the listing is read (F1, BH-192, BH-193). No three.js in here, and no clock
// of its own: tick(ms). The 3D follows it with world.showClaims(flat, stops), see index.js.
import { resultWords } from "../tasks/claim_words.js";
import { inout } from "./camera.js";
import { pinsOf } from "./pins.js";

const GO = 1200, STAY = 1300; // ms to the next claim, and at it
const NEARER = 0.75; // of the distance from which the house is seen
const same = (a, b) => a.every((v, i) => v === b[i]);
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/** Points are [east, north, up] in the house's own metres. */
export function createClaimStops(house, floor) {
  const labels = new Map(), queue = []; // the places that wait
  let camera, step, go = GO, leg = null, last = null, stopped = false; // step: from a claim to the camera that looks at it
  /** The 3D says where its camera stands: the way begins there. calm (reduced motion): each change is there at once. */
  function start({ position, target }, { calm = false } = {}) {
    camera = { position, target }; leg = null; go = calm ? 0 : GO;
    step = position.map((v, i) => (v - target[i]) * NEARER);
  }
  const middle = [...house.at, house.top / 2], far = house.top * 4;
  start({ target: middle, position: mix(middle, [middle[0] + Math.sin(house.yaw), middle[1] - Math.cos(house.yaw), middle[2] + 0.7], far) });

  return {
    start,
    add(claim) {
      const key = JSON.stringify([claim.quote, claim.kind]), [pin] = pinsOf(house, floor, [claim]).pins, known = labels.has(key);
      if (!pin) return;
      labels.set(key, { quote: claim.quote, kind: claim.kind, at: pin.at, result: resultWords(claim) || undefined });
      const there = queue.length ? queue : leg ? [leg.at] : [];
      if (!known && !stopped && !there.some((at) => same(at, pin.at))) queue.push(pin.at); // one stop for the claims of one place
    },
    /** The camera stays where it is, for good. */
    tap() { stopped = true; queue.length = 0; },
    tick(ms) {
      const passed = last === null ? 0 : Math.max(0, ms - last);
      last = ms;
      if (stopped) return;
      if (leg) leg.t += passed;
      if (queue.length && (!leg || leg.t >= go + STAY)) leg = { at: queue.shift(), from: camera, t: 0 };
      if (!leg) return;
      const k = leg.t >= go ? 1 : inout(leg.t / go);
      camera = { target: mix(leg.from.target, leg.at, k), position: mix(leg.from.position, leg.at.map((v, i) => v + step[i]), k) };
    },
    camera: () => camera,
    labels: () => [...labels.values()],
    get stopped() { return stopped; },
    /** Is the camera on its way, or has it a place to go to? */
    get moving() { return !stopped && (queue.length > 0 || (!!leg && leg.t < go)); },
  };
}
