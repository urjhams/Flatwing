// How loud a night plays next to the companion's voice. A person talking one metre away is about 60 dB,
// so a wall with 60 dB plays exactly as loud as the voice, and 39 dB plays 21 dB below it.
export const VOICE_DB = 60;
export const gain = (db, night, voice) => 10 ** ((db - VOICE_DB - (night.lufs - voice.lufs)) / 20);
