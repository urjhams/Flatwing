# Audio plan

The name is Flatwing. It is one field in `lines.json`.

## What sound is for

1. **Hear the night.** The strongest use. The visitor hears the street side and the yard side of the same house. No text explains 21 dB as fast.
2. **The companion has a voice.** Short lines, only after a tap.
3. **The owner's agent has a different voice.** You hear that two parties are talking.
4. **Say it at the viewing.** Eight German questions, spoken, with the English meaning. Useful for anyone who hunts for a flat in Berlin without good German.

Not for the contest video: the challenge wants the entrant to explain the project, not an AI voice. Your words are in `FILM.md`.

## Rules

- Nothing plays by itself. The first sound needs a tap, and one button turns all sound off.
- Every clip has its text on screen. The site works fully without sound.
- Everything is recorded once and stored as a file. The site never calls ElevenLabs, so no key can leak and no visitor can use up credits. The files stay usable after the three months.
- The voice never speaks a number about a flat the visitor pasted. Those numbers are not known in advance, and glued-together clips sound bad. They stay on screen.
- Do not clone a real person's voice. Pick from the voice library.
- Say on the page: "The sound is generated. The difference in loudness follows Berlin's noise map."

## How the night stays honest

One street recording plays for both sides. Only the loudness changes, by exactly the difference in the noise map.

- A person talking one metre away is about 60 dB. The companion speaks first and asks you to set your volume by the voice.
- The street side of the Kreuzberg flat has 60 dB at night, so it plays as loud as the voice. The yard side has 39 dB, so it plays 21 dB lower.
- `level.js` does this. It uses the measured loudness of each file from `audio.json`, so a louder recording does not cheat.
- The map gives a night average outside the wall. With the window closed it is much quieter, and a single truck is louder. The page says "window open, average night".

## Voices to choose

| Role | Sounds like | Must be able to |
|---|---|---|
| Companion | Warm, dry humour, thirties or forties, a friend who has seen forty viewings. Not a cartoon, not an advert | Speak English and natural German |
| Owner | Polite, short, office voice. Clearly someone else | Speak English |

Test each candidate with `hello`, `level` and `de_side`. If the German sounds foreign, take another voice.

## What gets recorded

`lines.json` holds all of it: text, place in the product, priority, German with English caption.

| Group | Clips | First |
|---|---|---|
| Companion | 15 | 8 |
| Owner's agent | 4 | 2 |
| German questions | 8 | 0 |
| Sounds: street, rail, flight, walls, wings out, wings back | 6 | 4 |

14 of 33 clips are enough for the demo.

## Cost

1,398 characters of speech and 52.5 seconds of sound, three takes each: about 4,200 credits for speech and between 1,700 and 6,300 for sounds. The range is wide because ElevenLabs' pages and reviews give different prices for sounds. Even the high end, about 10,500, is under 2% of the 600,000 credits a Pro month holds.

## Steps

1. Pick the two voices and write their ids into `lines.json`.
2. `node voice.mjs plan` shows the count and the cost.
3. Set `ELEVENLABS_API_KEY` in the terminal only. Then `node voice.mjs make hello level de_side` for a first test, and `node voice.mjs make` for the rest.
4. Listen to the three takes. Write the best ones into `picks.json`, for example `{ "hello": 2 }`. Take 1 is used otherwise.
5. `node voice.mjs build` copies them to `public/audio` and writes `audio.json` with captions, length and loudness.

A changed line is recorded again. An unchanged line is never paid for twice.

## Check before the demo

- [ ] `hello` and `street` on a real iPhone, also with the silent switch on
- [ ] The loop of `night_road` has no audible seam
- [ ] Street and yard differ clearly on laptop speakers, not only on headphones
- [ ] Sound off: the whole demo still makes sense
- [ ] The German questions checked by a native speaker

## Not tested yet

The script ran against a stand-in, not against ElevenLabs, because the key is yours. The names of the settings follow the ElevenLabs reference as of 22 December 2026. The older sound model `eleven_text_to_sound_v2` is switched off on 1 March 2027, so the plan uses version 3.
