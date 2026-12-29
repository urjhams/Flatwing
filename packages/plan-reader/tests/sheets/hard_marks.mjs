// Pictures on which sheet/marks.js still reads a mark that is not there, kept as data for the assembly's test (lane A11):
// without a compass or a city outline that fits it, such a map stays a guess and never comes out sure. "drawn" is what is on
// the page, "read" is what readMarks gave on 28 December 2026. STILL WRONG.
//
// for (const c of HARD_MARKS) { const { image, flat } = c.picture(); await readMarks(image, { flat }); }
import { createCanvas } from "@napi-rs/canvas";

/** A logo: a drawn rectangle with a filled square in it, beside the flat. */
function logo() {
  const c = createCanvas(1600, 1100), p = c.getContext("2d");
  p.fillStyle = "#fff"; p.fillRect(0, 0, 1600, 1100);
  p.strokeStyle = p.fillStyle = "#000"; p.lineWidth = 3; p.strokeRect(1100, 100, 240, 80); p.fillRect(1110, 110, 60, 60);
  return { image: { data: p.getImageData(0, 0, 1600, 1100).data, width: 1600, height: 1100 }, flat: [50, 50, 900, 1000] };
}

export const HARD_MARKS = [{ name: "a logo of a rectangle with a filled square", picture: logo, drawn: "no small map", read: "map { along: 0.17, side: \"both\", houseAxis: 90 }" }];
