// The light of the city for one number, `day`: 0 is night, 0.5 first light, 1 day. No three.js in here.
// Every number comes from prototype/world.js (SKY, col and draw).

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);

/** sky on top and low, haze, houses, ground, light from the sky, sun or moon with its strength and height */
export const SKY = [
  { top: "#050a1f", low: "#24376f", fog: "#182551", base: "#25366b", ground: "#141f45", hemi: "#7f97ea", hemiI: 1.25, sun: "#9fb6ff", sunI: 1.5, el: 0.62 },
  { top: "#6d86c4", low: "#ffd3b0", fog: "#e6c6bd", base: "#eadde2", ground: "#c6b7c2", hemi: "#e3d6f2", hemiI: 1.45, sun: "#ffbe8a", sunI: 2.1, el: 0.3 },
  { top: "#b4d0ec", low: "#eaf0f4", fog: "#dfe6ec", base: "#f8f8f7", ground: "#cfd4d8", hemi: "#e3edff", hemiI: 1.3, sun: "#fff6e8", sunI: 2.7, el: 0.66 },
];

// three.js mixes colours in linear light and writes them back as sRGB. These are its own two formulas, so the
// page, the haze and the theme colour are the same colour.
const toLinear = (c) => (c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4));
const toScreen = (c) => (c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 0.41666) - 0.055);
/** [r, g, b] in linear light of "#rrggbb". */
export const linear = (hex) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
/** "#rrggbb" of a colour in linear light. */
export const hexOf = (rgb) => "#" + rgb.map((c) => Math.round(clamp(toScreen(c) * 255, 0, 255)).toString(16).padStart(2, "0")).join("");

const STOPS = SKY.map((stop) => Object.fromEntries(Object.entries(stop).map(([key, v]) => [key, typeof v === "string" ? linear(v) : v])));

/** Everything in SKY for this moment. Colours are [r, g, b] in linear light, ready for color.setRGB(). */
export function skyAt(day) {
  const k = clamp(day), i = k < 0.5 ? 0 : 1, t = k * 2 - i, now = {};
  for (const key in STOPS[i]) {
    const a = STOPS[i][key], b = STOPS[i + 1][key];
    now[key] = typeof a === "number" ? mix(a, b, t) : a.map((c, j) => mix(c, b[j], t));
  }
  return now;
}

/** The colour of the browser's bars: the top of the sky. */
export const themeColor = (day) => hexOf(skyAt(day).top);

/** The page behind the houses. */
export function skyCss(day) {
  const { top, low, fog } = skyAt(day);
  return `linear-gradient(${hexOf(top)}, ${hexOf(low)} 46%, ${hexOf(fog)} 62%)`;
}

/** 1 at night, 0 from first light on: how much the house glows from inside. */
export const nightShare = (day) => 1 - smooth(clamp(day * 1.6));

/** Where the sun or the moon stands, when no hour is chosen: [angle around, height], in radians. */
export const sunAngle = (day) => [mix(-2.2, -0.95, day), skyAt(day).el];

/** Where the haze starts and where it is complete, in metres from the camera. haze 1 hides the city. */
export function fogAt(day, dist, haze = 0) {
  const near = dist * mix(0.95, 1.05, day) + 60, far = near + mix(420, 620, day), k = haze > 0 ? smooth(haze) : 0;
  return { near: mix(near, dist * 0.05, k), far: mix(far, dist * 0.42, k) };
}

/** The warm light of the flat at night: the soft disc around the house and the lamp in it. */
export function glowAt(day, { dist, flat = 0, haze = 0 }) {
  const on = nightShare(day) * (1 - flat) * (1 - haze), away = clamp((dist - 90) / 240);
  return { opacity: on * mix(0.4, 0.62, away), scale: mix(44, 92, away), lamp: on * mix(260, 620, away) };
}

// The soft disc around the house at night. The prototype drew it on a canvas with an alpha that ends at 0, and the iPhone
// showed teal specks: taking such an alpha out of 8-bit colours again runs over, and red falls to 0. Here every pixel is
// solid. The colour itself ends in black, and black adds nothing to the picture.
const GLOW = [[0, 255, 205, 120, 0.8], [0.3, 255, 176, 80, 0.32], [1, 255, 150, 60, 0]]; // place, red, green, blue, strength
/** size by size pixels, 4 bytes each, as colours of the screen (sRGB). */
export function glowPixels(size = 128) {
  const pixels = new Uint8Array(size * size * 4), half = size / 2;
  for (let i = 0; i < size * size; i++) {
    const away = Math.min(1, Math.hypot((i % size) + 0.5 - half, Math.floor(i / size) + 0.5 - half) / half);
    const [a, b] = away < GLOW[1][0] ? GLOW : GLOW.slice(1), k = (away - a[0]) / (b[0] - a[0]), strength = mix(a[4], b[4], k);
    for (let c = 0; c < 3; c++) pixels[i * 4 + c] = Math.round(toScreen(mix(a[c + 1], b[c + 1], k) / 255) * strength * 255);
    pixels[i * 4 + 3] = 255;
  }
  return pixels;
}

/** Calls onSky({ night, themeColor }) when one of the two is new, not on every frame. */
export function createSkyReport(onSky = () => {}) {
  let last = null, lastDay = null;
  return (day) => {
    if (day === lastDay) return;
    lastDay = day;
    const now = { night: day < 0.5, themeColor: themeColor(day) };
    if (last && last.night === now.night && last.themeColor === now.themeColor) return;
    last = now;
    onSky({ ...now });
  };
}
