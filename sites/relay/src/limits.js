// The limits of model calls per day (UTC): per address and for the whole relay. Per address the scheme of the
// answer cards: of the caller only the address is used, kept as a hash with a salt of the day, never in clear.
// Both have a budget of neurons. A call first reserves its worst case on both rows and gives back what it did not use.

// Accepted: one address may make 60 of the day's 240 calls, so four addresses with small calls can use the day up.
// The day comes back at 00:00 UTC, and the page works without the assistant.
const PER_DAY = 60;
export const CALLS_A_DAY = 240;
// The free plan gives 10,000 neurons a day; the other 1,000 are a margin (spike/model/NOTES.md, "Neurons",
// from https://developers.cloudflare.com/workers-ai/platform/pricing/).
export const DAY_NEURONS = 9000;
// What one address may take of the day: 2,500 of the 9,000, so that one visitor can run the official check and ask about
// 25 questions (docs/agent/MODEL_BUDGET.md, option B, the builder's decision of 26 December 2026). Three addresses can use
// their whole share and a fourth a part; the day's total above still ends the free assistant for everybody.
export const ADDRESS_NEURONS = 2500;
// Gemma 4, neurons per million tokens (same source).
export const INPUT_RATE = 9091;
export const OUTPUT_RATE = 27273;
// Allowed for the chat template on top of one token per byte: our own margin, not a published figure. The one
// measured prompt without a picture was 89 tokens in all (spike/model/NOTES.md, "Binding and measured results").
export const TEMPLATE_TOKENS = 500;
export const EVERYBODY = 'everybody'; // the key of the day's row for the whole relay; an address hash is 64 hex digits
// ponytail: Otari's day is one more row of hits, with millionths of a dollar in the column "neurons" and its calls
// in n, so the database needs no change. Give it a column of its own if anything ever sums that column over rows.
export const OTARI = 'otari';
export const OTARI_DAY_USD = 0.1; // the default of the setting OTARI_DAY_USD

const price = (input, output) => (input * INPUT_RATE + output * OUTPUT_RATE) / 1e6;
const neurons = (input, output) => Math.ceil(price(input, output));
// The most a call can cost: a token holds at least one byte of text.
export const worstNeurons = (bytes, maxOutput) => neurons(bytes + TEMPLATE_TOKENS, maxOutput);

// What a call cost by the usage records of the chunks of its answer, rounded up once, or null when none says.
// A record counts by its neurons, else by its tokens; one with neither adds nothing.
// Workers AI gives each chunk its own part (prompt_tokens above 0 in the first one only), so the parts are added.
// Only when every record that says something repeats one prompt_tokens above 0 and no figure falls, each holds
// the total so far: then the last one is the total. In doubt the parts are added, the larger reading.
export function usedNeurons(records) {
  const figure = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  const said = [];
  for (const record of records) {
    const { neurons: given, prompt_tokens: input, completion_tokens: output } = record ?? {};
    const cost = figure(given) && given > 0 ? given : figure(input) && figure(output) ? price(input, output) : 0;
    if (cost > 0) said.push({ cost, input });
  }
  if (!said.length) return null;
  const first = said[0].input;
  const running = said.length > 1 && figure(first) && first > 0
    && said.every(({ cost, input }, i) => input === first && (i === 0 || cost >= said[i - 1].cost));
  return Math.ceil(running ? said.at(-1).cost : said.reduce((sum, { cost }) => sum + cost, 0));
}

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

// A home connection usually holds a whole IPv6 /56, so the /56 counts as one address: with /64s, one subscriber
// could move from network to network and use up the whole day. Someone with many separate networks still can; a
// relay without keys cannot prevent that. IPv4, also written as IPv6, stays as it is.
function caller(ip) {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.split('::').map((part) => (part ? part.split(':') : []));
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  const [a, b, c, d] = Array.from({ length: 4 }, (_, i) => parseInt(groups[i] ?? '0', 16));
  return [a, b, c, d & 0xff00].map((group) => group.toString(16)).join(':');
}

// Counts this call for its address. Returns the day and the key of the address, or null when it is over today's
// limit of calls. Older days are deleted.
export async function countCall(request, db) {
  const day = new Date().toISOString().slice(0, 10);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const { meta } = await db.prepare('INSERT OR IGNORE INTO salts (day, salt) VALUES (?, ?)').bind(day, salt).run();
  if (meta.changes === 1) { // the first call of the day
    await db.prepare('DELETE FROM salts WHERE day < ?').bind(day).run();
    await db.prepare('DELETE FROM hits WHERE day < ?').bind(day).run();
  }
  const today = await db.prepare('SELECT salt FROM salts WHERE day = ?').bind(day).first('salt');
  const who = await sha256(today + caller(request.headers.get('CF-Connecting-IP') ?? ''));
  const count = await db.prepare('INSERT INTO hits (day, who, n) VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1 RETURNING n')
    .bind(day, who).first('n');
  return count > PER_DAY ? null : { day, who };
}

const give = (db, day, who, neurons) => db.prepare('UPDATE hits SET neurons = neurons + ? WHERE day = ? AND who = ?')
  .bind(neurons, day, who).run();

// Reserves the worst case of a counted call, for its address and for the whole relay. Returns null, or whose limit
// it does not fit ('address' or 'everybody'); then nothing stays reserved. Each limit is checked and added in one
// statement, so calls at the same moment cannot both slip through.
export async function reserve(db, { day, who }, worst) {
  const mine = await db.prepare('UPDATE hits SET neurons = neurons + ? WHERE day = ? AND who = ? AND neurons + ? <= ? RETURNING n')
    .bind(worst, day, who, worst, ADDRESS_NEURONS).first('n');
  if (mine === null) return 'address';
  let counted = null;
  try {
    await db.prepare('INSERT OR IGNORE INTO hits (day, who, n, neurons) VALUES (?, ?, 0, 0)').bind(day, EVERYBODY).run();
    counted = await db.prepare('UPDATE hits SET n = n + 1, neurons = neurons + ? WHERE day = ? AND who = ? AND n < ? AND neurons + ? <= ? RETURNING n')
      .bind(worst, day, EVERYBODY, CALLS_A_DAY, worst, DAY_NEURONS).first('n');
  } finally {
    if (counted === null) await give(db, day, who, -worst);
  }
  return counted === null ? 'everybody' : null;
}

// For a call that Workers AI refused before it ran: takes its reservation and the call itself off both rows of its
// day. One statement, so nothing is left half given back.
export async function giveBack(db, { day, who }, reserved) {
  await db.prepare('UPDATE hits SET n = n - 1, neurons = neurons - ? WHERE day = ? AND who IN (?, ?)')
    .bind(reserved, day, who, EVERYBODY).run();
}

// Puts what a call really used in the place of its reservation, in both rows of the day it was reserved, also after
// midnight. Once the first call of a new day has deleted those rows, nothing changes.
export async function settle(db, { day, who }, reserved, used) {
  await db.prepare('UPDATE hits SET neurons = neurons + ? WHERE day = ? AND who IN (?, ?)')
    .bind(used - reserved, day, who, EVERYBODY).run();
}

// Otari's day in millionths of a dollar. Reserves the worst case of one call; false when it does not fit under
// the limit, and then nothing is reserved. Checked and added in one statement, as above.
export async function reserveDollars(db, day, worst, limit) {
  await db.prepare('INSERT OR IGNORE INTO hits (day, who, n, neurons) VALUES (?, ?, 0, 0)').bind(day, OTARI).run();
  const counted = await db.prepare('UPDATE hits SET n = n + 1, neurons = neurons + ? WHERE day = ? AND who = ? AND neurons + ? <= ? RETURNING n')
    .bind(worst, day, OTARI, worst, limit).first('n');
  return counted !== null;
}

// Puts what an Otari call really cost in the place of its reservation.
export async function settleDollars(db, day, reserved, used) {
  await db.prepare('UPDATE hits SET neurons = neurons + ? WHERE day = ? AND who = ?').bind(used - reserved, day, OTARI).run();
}
