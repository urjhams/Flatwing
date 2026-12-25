// What is heard behind each wall at night, made in the browser as the prototype makes it (prototype/app.js, hear): no
// audio file, no network. The street has cars going by, the yard only a low steady rumble (part N5 of the plan of
// 2026-12-25). How loud each is comes from the city's noise figure, less what the window keeps out.
import { WINDOW } from "../walls.js";

let audio = null; // { context, gains: { street, yard } }, built on the first press: a browser lets sound start only from one

/** The choices for a wall, as [id, name for the button]. */
export const WINDOW_CHOICES = [["outside", "Outside"], ["tilted", "Window tilted"], ["closed", "Window closed"]];
/** Stands beside the sound buttons. */
export const VOLUME_NOTE = "How loud it really sounds depends on the volume of your device.";

const SECONDS = 9;
// The street's rumble is 2.1 between the cars and 9.1 beside one. This is its average power, so that one figure is as loud on both sides.
const STEADY = 4.96;

/** Nine seconds of one side for one ear, to be looped, as numbers from -1 to 1. */
export function waveOf(side, rate, ear = 0) {
  const length = rate * SECONDS, data = new Float32Array(length), blend = side === "yard" ? rate : 0, fade = rate / 5;
  let rumble = 0;
  for (let i = -rate; i < length + blend; i++) { // a second before the start, until the rumble has its strength
    rumble = (rumble + 0.021 * (Math.random() * 2 - 1)) / 1.021;
    if (i < 0) continue;
    if (side !== "yard") {
      const passing = Math.max(0, Math.sin(Math.PI * (((i / length) * 3 + ear * 0.06) % 1))) ** 6;
      data[i] = rumble * (2.1 + 7 * passing) * Math.min(1, i / fade, (length - i) / fade);
    } else if (i < length) data[i] = rumble * STEADY * (i < blend ? Math.sqrt(i / blend) : 1);
    else data[i - length] += rumble * STEADY * Math.sqrt(1 - (i - length) / blend); // the end runs on into the start: no gap in a steady sound
  }
  return data;
}

/** One side, looped through a low pass filter. Silent until a level is set. */
function play(context, side) {
  const buffer = context.createBuffer(2, context.sampleRate * SECONDS, context.sampleRate);
  for (const ear of [0, 1]) buffer.getChannelData(ear).set(waveOf(side, context.sampleRate, ear));
  const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
  source.buffer = buffer;
  source.loop = true;
  filter.type = "lowpass";
  filter.frequency.value = 900;
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(context.destination);
  source.start();
  return gain;
}

/**
 * The sound of one wall, as loud as db says for outside. It ends the other wall's. window: "outside", "tilted" or "closed".
 * False when this browser cannot play it: the figures on the screen are all there is then.
 * It does not know whether the city calculated the street: a page that has the noise figure asks hearWall().
 */
export function playWall(side, db, window = "outside") {
  const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Context || !Number.isFinite(db)) return false;
  try {
    audio ??= { context: new Context(), gains: {} };
    const { context, gains } = audio, own = (gains[side] ??= play(context, side));
    context.resume();
    for (const gain of Object.values(gains)) if (gain !== own) gain.gain.setTargetAtTime(0, context.currentTime, 0.12);
    own.gain.setTargetAtTime(0.55 * 10 ** ((db - (WINDOW[window] ?? 0) - 60) / 20), context.currentTime, 0.18);
    return true;
  } catch {
    return false;
  }
}

/**
 * The sound of one side of a house: { ok: true }, or { ok: false, reason } with a sentence for the page, and then nothing
 * is heard. noise: the value of the night noise figure (docs/agent/CONTRACTS.md). A street that is not calculated has no
 * sound (D-018). window: an id of WINDOW_CHOICES.
 */
export function hearWall(side, noise, window = "outside") {
  const { db, calculated } = noise?.[side] ?? {};
  const reason = !WINDOW_CHOICES.some(([id]) => id === window) ? `The window can be: ${WINDOW_CHOICES.map(([id]) => id).join(", ")}.`
    : side === "street" && calculated === false ? "The city did not calculate the street in front of this house, so there is no sound for this side."
    : side === "street" && calculated !== true ? "It could not be checked whether the city calculated the street in front of this house, so there is no sound for this side."
    : db == null ? "The city has no figure for this side."
    : playWall(side, db, window) ? null : "This browser cannot play the sound.";
  if (!reason) return { ok: true };
  stopSound();
  return { ok: false, reason };
}

export function stopSound() {
  for (const gain of Object.values(audio?.gains ?? {})) gain.gain.setTargetAtTime(0, audio.context.currentTime, 0.12);
}
