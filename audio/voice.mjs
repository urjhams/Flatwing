// Makes every recording once and stores it as a file. The key never leaves this computer.
//   node voice.mjs plan            what there is, and what it costs at most
//   node voice.mjs make [id ...]   records what is missing into takes/ (three takes each)
//   node voice.mjs build           copies the chosen takes into OUT with captions, length and loudness
import { readFile, writeFile, mkdir, copyFile, access } from "node:fs/promises";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
const L = JSON.parse(await readFile("lines.json", "utf8")), [cmd = "plan", ...only] = process.argv.slice(2);
const API = process.env.ELEVENLABS_API ?? "https://api.elevenlabs.io", KEY = process.env.ELEVENLABS_API_KEY, OUT = process.env.OUT ?? "public/audio";
const say = (s) => s.replaceAll("{name}", L.name), has = (p) => access(p).then(() => true, () => false);
const speech = L.speech.map((x) => ({ ...x, kind: "speech", text: say(x.text) })), sound = L.sound.map((x) => ({ ...x, kind: "sound" }));
const all = [...speech, ...sound], ids = all.map((x) => x.id);
if (new Set(ids).size !== ids.length) throw new Error("two entries share an id");
for (const id of only) if (!ids.includes(id)) throw new Error(`no entry called ${id}`);
// The text is part of the file name, so a changed line is recorded again and an unchanged one is not paid for twice.
const tag = (x) => createHash("sha256").update([x.text, x.kind === "speech" ? L.voices[x.voice] + L.speech_model : `${x.seconds}${!!x.loop}${L.sound_model}`].join("|")).digest("hex").slice(0, 8);
const file = (x, n) => `takes/${x.id}.${tag(x)}.${n}.mp3`;

if (cmd === "plan") {
  const chars = speech.reduce((a, x) => a + x.text.length, 0), secs = sound.reduce((a, x) => a + x.seconds, 0), n = L.takes;
  const by = (p) => all.filter((x) => x.priority === p).length;
  console.log(`${speech.length} spoken lines, ${chars} characters. ${sound.length} sounds, ${secs} seconds. ${by(1)} needed for the demo, ${by(2)} nice to have.`);
  console.log(`With ${n} takes: about ${chars * n} credits for speech, between ${secs * n * 11} and ${secs * n * 40} for sounds.`);
} else if (cmd === "make") {
  if (!KEY) throw new Error("set ELEVENLABS_API_KEY first");
  await mkdir("takes", { recursive: true });
  for (const x of all.filter((x) => !only.length || only.includes(x.id))) for (let n = 1; n <= L.takes; n++) {
    if (await has(file(x, n))) continue;
    if (x.kind === "speech" && L.voices[x.voice] === "PUT_VOICE_ID") throw new Error(`choose a voice for "${x.voice}" in lines.json`);
    const [path, body] = x.kind === "speech"
      ? [`/v1/text-to-speech/${L.voices[x.voice]}`, { text: x.text, model_id: L.speech_model, language_code: x.lang }]
      : ["/v1/sound-generation", { text: x.text, model_id: L.sound_model, duration_seconds: x.seconds, loop: !!x.loop }];
    const r = await fetch(`${API}${path}?output_format=mp3_44100_128`, { method: "POST", headers: { "xi-api-key": KEY, "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`${x.id}: ${r.status} ${(await r.text()).slice(0, 300)}`);
    await writeFile(file(x, n), Buffer.from(await r.arrayBuffer())); console.log("made", file(x, n));
  }
} else if (cmd === "build") {
  await mkdir(OUT, { recursive: true }); const pick = JSON.parse(await readFile("picks.json", "utf8").catch(() => "{}")), out = {}, missing = [];
  for (const x of all) {
    const from = file(x, pick[x.id] ?? 1); if (!(await has(from))) { missing.push(x.id); continue; }
    await copyFile(from, `${OUT}/${x.id}.mp3`);
    const seconds = +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", from]).toString();
    const log = spawnSync("ffmpeg", ["-hide_banner", "-i", from, "-af", "ebur128", "-f", "null", "-"]).stderr.toString();
    const lufs = +(log.match(/I:\s+(-?[\d.]+) LUFS/g)?.at(-1).match(/-?[\d.]+/)[0] ?? NaN);
    out[x.id] = { src: `${x.id}.mp3`, seconds: +seconds.toFixed(2), lufs, ...(x.loop ? { loop: true } : {}), ...(x.kind === "speech" ? { lang: x.lang, said: x.text, caption: x.caption ?? x.text } : { caption: x.where }) };
  }
  await writeFile(`${OUT}/audio.json`, JSON.stringify(out, null, 1)); console.log(`${Object.keys(out).length} ready in ${OUT}`, missing.length ? `missing: ${missing.join(", ")}` : "");
} else throw new Error("use plan, make or build");
