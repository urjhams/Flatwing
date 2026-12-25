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

// Change this whenever the consent text changes.
export const CONSENT_VERSION = '2026-12-23';

// "Try it as the owner": a trial card is only for Flatwing's three sample flats and ends after one day.
// It has its own consent text, and that text's version marks the card as a trial. Keep the "trial-" in front.
export const TRIAL_CONSENT_VERSION = 'trial-2026-12-25';
export const TRIAL_FLATS = { 'WS-101': 'Kreuzberg', 'WS-102': 'Karlshorst', 'WS-103': 'Marzahn' };
export const isTrial = (version) => version.startsWith('trial-');
