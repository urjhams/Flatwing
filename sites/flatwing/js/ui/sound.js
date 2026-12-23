// The street behind each wall at night, made in the browser as the prototype makes it (prototype/app.js, hear): no
// audio file, no network. Both walls play the same street. Only the level differs, by the city's noise figure.
let audio = null; // { context, gain }, built on the first press: a browser lets sound start only from one

/** Nine seconds of a low rumble with cars going by, looped, through a low pass filter. Silent until a level is set. */
function street(context) {
  const length = context.sampleRate * 9;
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let rumble = 0;
    for (let i = 0; i < length; i++) {
      rumble = (rumble + 0.021 * (Math.random() * 2 - 1)) / 1.021;
      const passing = Math.max(0, Math.sin(Math.PI * (((i / length) * 3 + channel * 0.06) % 1))) ** 6;
      data[i] = rumble * (2.1 + 7 * passing) * Math.min(1, i / 9000, (length - i) / 9000);
    }
  }
  const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
  source.buffer = buffer;
  source.loop = true;
  filter.type = "lowpass";
  filter.frequency.value = 900;
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(context.destination);
  source.start();
  return { context, gain };
}

/**
 * The sound of one wall, as loud as db says. There is one street, so this also ends the other wall's level.
 * False when this browser cannot play it: the figures on the screen are all there is then.
 */
export function playWall(side, db) {
  const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Context || !Number.isFinite(db)) return false;
  try {
    audio ??= street(new Context());
    audio.context.resume();
    audio.gain.gain.setTargetAtTime(0.55 * 10 ** ((db - 60) / 20), audio.context.currentTime, 0.18);
    return true;
  } catch {
    return false;
  }
}

export function stopSound() {
  audio?.gain.gain.setTargetAtTime(0, audio.context.currentTime, 0.12);
}
