// The hours of sun an added address gets: worked out from the register's outlines and floors (SPEC section 6, "Sun").
import test from "node:test";
import assert from "node:assert/strict";
import { sunHours } from "../js/sun.js";

const box = (west, south, east, north) => [[west, south], [east, south], [east, north], [west, north], [west, south]];
const HOUSE = box(-5, -5, 5, 5);
const ground = (street, around = [], floors = 5) => ({ centre: [0, street[1] * 4], outline: HOUSE, floors, street, around });
const SOUTH = [0, -1], EAST = [1, 0];

// BH-003
test("a house alone on a plain gets the hours the sun is in front of each wall", () => {
  const south = sunHours(ground(SOUTH));
  assert.ok(south.street >= 11.6 && south.street <= 12.2, `south wall: ${south.street}`);
  assert.ok(south.yard <= 0.5, `north wall: ${south.yard}`);
  const east = sunHours(ground(EAST));
  for (const side of [east.street, east.yard]) assert.ok(side >= 5.6 && side <= 6.4, `east and west walls: ${side}`);
});

// BH-003
test("a tall neighbour to the south takes the midday hours, a low one far off takes none", () => {
  const free = sunHours(ground(SOUTH)).street;
  const tower = sunHours(ground(SOUTH, [{ outline: box(-8, -30, 8, -22), floors: 20 }])).street;
  // The tower is 16 m wide and 16.5 m from the wall: it hides the sun about 26 degrees to each side of south.
  assert.ok(free - tower > 2.5 && free - tower < 5, `${free} against ${tower}`);
  assert.equal(sunHours(ground(SOUTH, [{ outline: box(-8, -520, 8, -512), floors: 2 }])).street, free);
});

// BH-003
test("the house's own wing shades its wall, as a neighbour does", () => {
  const open = sunHours(ground(SOUTH)).street;
  // An L: a wing that runs 20 m to the south along the west end of the south wall.
  const wing = [[-5, -25], [-3, -25], [-3, -5], [5, -5], [5, 5], [-5, 5], [-5, -25]];
  const shaded = sunHours({ ...ground(SOUTH), outline: wing, centre: [1, -5] }).street;
  assert.ok(shaded < open - 1, `${open} against ${shaded}`);
});

// BH-003
test("a wall built against another house gives no figure for that side", () => {
  const behind = { outline: box(-5, 5, 5, 15), floors: 5 };
  assert.equal(sunHours(ground(SOUTH, [behind])).yard, null);
});

// BH-003
// changed by the plan of 2026-12-25, parts N and S (D-021): the sun is for the floor that is asked, not for the middle one
test("the figure is for the floor that is asked: a low neighbour shades the ground floor more than the fourth", () => {
  const low = [{ outline: box(-40, -16, 40, -10), floors: 3 }];
  const bungalow = sunHours(ground(SOUTH, low, 1), 0);
  const tall = sunHours(ground(SOUTH, low, 9), 4);
  assert.equal(bungalow.floor, 0);
  assert.equal(tall.floor, 4);
  assert.ok(tall.street > bungalow.street, `${tall.street} against ${bungalow.street}`);
});
