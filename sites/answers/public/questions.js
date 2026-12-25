// The fixed questions of an answer card: { key: [label, { code: label }] }. No free text.
// The page for owners shows them; the function accepts these keys and codes and nothing else.
const yesNo = { yes: 'Ja', no: 'Nein' };

export const QUESTIONS = {
  side: ['Schlafzimmer', { yard: 'Hof', street: 'Straße' }],
  cats: ['Katze', yesNo],
  offer: ['Noch frei', yesNo],
  heat: ['Heizung läuft', yesNo],
};

// The same in English: { key: [label, { code: word }] }.
const YES_NO = { yes: 'Yes', no: 'No' };
export const ENGLISH = {
  side: ['Bedroom', { yard: 'Yard', street: 'Street' }],
  cats: ['Cat', YES_NO],
  offer: ['Still free', YES_NO],
  heat: ['Heating works', YES_NO],
};

// For the rent check, all optional: what only the owner can say about the rent. The keys and codes are the ones the
// Flatwing page takes from a card (docs/agent/CONTRACTS.md). The year built is a number, so it has no codes.
export const RENT_HEADING = ['Für die Mietprüfung (freiwillig)', 'For the rent check (optional)'];
// The exceptions of § 556g Abs. 1a BGB first, then the flats that the cap does not cover: { code: [German, English] }.
const EXCEPTIONS = {
  none: ['Keine', 'None'],
  first_use: ['Erste Nutzung nach dem 1. Oktober 2014', 'First used after 1 October 2014'],
  full_modernisation: ['Erste Vermietung nach umfassender Modernisierung', 'First letting after a comprehensive modernisation'],
  previous_rent: ['Die Vormiete war schon höher', 'The tenant before already paid more'],
  modernised: ['Modernisiert in den letzten drei Jahren', 'Modernised in the last three years'],
  temporary: ['Nur zum vorübergehenden Gebrauch vermietet', 'Let only for temporary use'],
  landlords_home: ['Teil der Wohnung, in der die Vermieterin selbst wohnt', "Part of the landlord's own home"],
  welfare: ['Für Menschen in dringender Wohnungsnot vermietet', 'Let for people in urgent need of housing'],
  dormitory: ['Zimmer in einem Studenten- oder Jugendwohnheim', 'A room in a student or youth residence'],
};
const inLanguage = (i) => Object.fromEntries(Object.entries(EXCEPTIONS).map(([code, words]) => [code, words[i]]));
export const RENT_QUESTIONS = {
  built: ['Baujahr'],
  furnished: ['Möbliert', yesNo],
  exception: ['Ausnahme von der Mietpreisbremse', inLanguage(0)],
};
Object.assign(ENGLISH, {
  built: ['Year built'],
  furnished: ['Furnished', YES_NO],
  exception: ['An exception to the rent cap', inLanguage(1)],
});

export const FIRST_YEAR = 1850;
/** A year a house can have been built in: a whole number from 1850 to this year. */
export const isBuiltYear = (n) => Number.isInteger(n) && n >= FIRST_YEAR && n <= new Date().getFullYear();

/** One answer of a card in words, [German, English], or null when it is none of the fixed ones. */
export function saidOf(key, value) {
  if (key === 'built') return isBuiltYear(value) ? [value, value] : null;
  const codes = Object.hasOwn(ENGLISH, key) ? (QUESTIONS[key] ?? RENT_QUESTIONS[key])[1] : {};
  return typeof value === 'string' && Object.hasOwn(codes, value) ? [codes[value], ENGLISH[key][1][value]] : null;
}

// The consent is the heading at the switch and the full sentences behind "What is stored". The short lines under the
// heading only sum them up. Change this whenever the words a person agrees to change.
export const CONSENT_VERSION = '2026-12-25-2';

// "Try it as the owner": a trial card is only for Flatwing's three sample flats and ends after one day.
// It has its own consent text, and that text's version marks the card as a trial. Keep the "trial-" in front.
export const TRIAL_CONSENT_VERSION = 'trial-2026-12-25-3';
export const TRIAL_FLATS = { 'WS-101': 'Kreuzberg', 'WS-102': 'Karlshorst', 'WS-103': 'Marzahn' };
export const isTrial = (version) => version.startsWith('trial-');
