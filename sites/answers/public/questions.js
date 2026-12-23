// The fixed questions of an answer card: { key: [label, { code: label }] }. No free text.
// The page for owners shows them; the function accepts these keys and codes and nothing else.
const yesNo = { yes: 'Ja', no: 'Nein' };

export const QUESTIONS = {
  side: ['Schlafzimmer', { yard: 'Hof', street: 'Straße' }],
  cats: ['Katze', yesNo],
  offer: ['Noch frei', yesNo],
  heat: ['Heizung läuft', yesNo],
};

// Change this whenever the consent text changes.
export const CONSENT_VERSION = '2026-12-23';
