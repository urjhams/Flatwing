// The plan that lane check gets (BH-335). Lane check counts the rooms itself, the way German listings count Zimmer.
const WORDS = {
  kitchen: ["kitchen", "küche", "kochnische", "kochen", "kochecke", "kochbereich"],
  bath: ["bath", "bathroom", "bad", "badezimmer", "dusche", "shower"],
  wc: ["wc", "toilet", "toilette"],
  hall: ["hall", "hallway", "corridor", "flur", "diele", "gang", "entrance", "eingang", "vorraum", "treppenhaus"],
  storage: ["storage", "storage room", "abstellraum", "abstellkammer", "kammer", "speisekammer", "pantry", "store room", "lager", "keller", "cellar",
    "hauswirtschaftsraum", "hwr", "waschküche", "utility", "utility room", "laundry", "ankleide"],
  balcony: ["balcony", "balkon", "loggia", "terrace", "terrasse"],
};

/** "kitchen", "bath", "wc", "hall", "storage", "balcony" or "room"; null when the name does not tell. */
export function roomKind(name) {
  const plain = (name ?? "").normalize("NFC").toLowerCase().replace(/[\s\d]+$/, "").trim();
  if (!plain) return null;
  const lists = Object.entries(WORDS);
  return lists.find(([, words]) => words.includes(plain))?.[0]
    // "Wohnen/Kochen" is the living room with its kitchen: one room.
    ?? (/wohnen|living/.test(plain) ? "room" : null)
    ?? (lists.some(([, words]) => words.some((word) => plain.includes(word))) ? null : "room");
}

export function planForCheck(reading, { sample = false } = {}) {
  if (!reading) return null;
  const kinds = reading.rooms.map((room) => roomKind(room.name));
  return {
    rooms: kinds.filter((kind) => kind === "room").length,
    unclear: kinds.filter((kind) => kind === null).length,
    all_rooms_read: sample || !reading.levels, // the Rooms step reads one drawing
    area: Math.round(reading.rooms.reduce((sum, room) => sum + room.m2, 0) * 10) / 10,
    scale: reading.scale ?? null,
    sample,
  };
}
