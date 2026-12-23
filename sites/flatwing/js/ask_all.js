// One question for all flats, sorted by door (SPEC section 3, "One sentence, every door"), slice CO-06.
// Each flat climbs the ladder of ladder.js. Flats of one partner share one card and one call, and only
// the domain, the flat numbers and the question leave.
import { climb } from "./ladder.js";

const PARTNERS = 4; // partner calls per question
const REFS = 8; // flat numbers per call (check_unit, docs/agent/CONTRACTS.md)
const SHORTER_THAN = 140; // what a consent card shows

/**
 * See tests/ask_all.test.mjs for the shapes of context and of the result. The result also has companies:
 * [{ flat, name, onList, knows: false, date }] for every flat a listed company does not know (answerSigns).
 */
export async function askAll(flats, fact, context = {}) {
  const { listings = {}, owners = [], demands, limits, consent, ask } = context;
  const look = (flat, more) => climb(flat, fact, { ...context, listing: listings[flat.id], open: undefined, consent: false, ...more });
  // What the visitor wanted when the card was made. It stays on the card and never leaves.
  const wanted = JSON.stringify([demands, limits]);
  const answers = [], messages = [], notes = [], companies = [], doors = new Map();

  for (const flat of flats) {
    const { answer, consent: door } = await look(flat);
    if (answer) answers.push({ flat: flat.id, ...answer });
    else if (!door) messages.push(flat.id);
    else {
      const to = doors.get(door.domain) ?? { domain: door.domain, question: door.sentence.slice(`Flat ${flat.ref}: `.length), flats: [], refs: [] };
      doors.set(door.domain, to);
      const refs = [...new Set([...to.refs, flat.ref])];
      const sentence = `${refs.length > 1 ? "Flats" : "Flat"} ${refs.join(", ")}: ${to.question}`;
      // A partner past the fourth and a flat that no longer fits in the call get the message.
      if ([...doors.keys()].indexOf(to.domain) >= PARTNERS || refs.length > REFS || sentence.length >= SHORTER_THAN) messages.push(flat.id);
      else Object.assign(to, { refs, sentence, flats: [...to.flats, flat] });
    }
  }

  const open = [...doors.values()].filter((to) => to.refs.length);
  const card = ({ domain, refs, sentence }) => ({ domain, name: owners.find((o) => o.domain === domain).name, refs, sentence, wanted });
  const cards = open.map(card);
  if (!consent) return { cards, answers, messages, notes, companies };

  // BH-015: a card that would read differently now was not agreed to. Then nothing is sent at all.
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (consent.some((agreed) => cards.some((now) => now.domain === agreed.domain && !same(now, agreed)))) {
    notes.push("Something changed since you read the card. Nothing was sent.");
    return { cards, answers, messages, notes, companies };
  }
  if (!consent.length) notes.push("Nothing was sent.");

  await Promise.all(open.map(async (to) => {
    if (!consent.some((agreed) => agreed.domain === to.domain)) return messages.push(...to.flats.map((f) => f.id));
    const { domain, refs, sentence } = to;
    let reply; // one call, and every flat of this partner reads it
    const once = () => (reply ??= Promise.resolve().then(() => ask({ domain, refs, sentence })));
    await Promise.all(to.flats.map(async (flat) => {
      const { answer, company, noAnswer } = await look(flat, { consent: true, ask: once });
      // A listed company that does not know the flat is a hard sign (SPEC section 3), also when that answers the question.
      if (company) {
        companies.push({ flat: flat.id, ...company });
        notes.push(`${company.name} does not know flat ${flat.ref}.`);
      }
      if (answer) return answers.push({ flat: flat.id, ...answer });
      messages.push(flat.id);
      if (noAnswer && !notes.includes(noAnswer)) notes.push(noAnswer);
    }));
  }));
  return { cards: [], answers, messages, notes, companies };
}
