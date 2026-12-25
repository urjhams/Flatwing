// The page of one card, /c/<code>#<listing number>. The function in functions/c sends the frame. This script takes the
// number from after the # (or asks for it), sends it in the body of the question, and shows the card.
import { ENGLISH, QUESTIONS, RENT_QUESTIONS, saidOf } from './questions.js';
import { both, cardLink, esc, lines, shareHtml, toClipboard, wireCopy } from './share.js';

const LISTING = /^[A-Za-z0-9-]{4,20}$/; // as the function checks it

/** The one page for a wrong code, a wrong number, and an old or deleted card. */
export const NO_CARD = `
  <h1 lang="en">No card for this code and number.</h1>
  <p class="en" lang="de">Keine Karte zu diesem Code und dieser Nummer.</p>
  ${lines('Check both, then open the link again.', 'Prüfen Sie beides und öffnen Sie den Link dann noch einmal.')}`;

/** The shared read of this card, as an agent calls it. */
export const callText = (code, ref) => `check_unit(${JSON.stringify({ code, ref })})`;

const at = (time, locale, word) => {
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) return '?';
  const part = (style) => new Intl.DateTimeFormat(locale, { ...style, timeZone: 'Europe/Berlin' }).format(date);
  return `${part({ dateStyle: 'long' })} ${word} ${part({ hour: '2-digit', minute: '2-digit' })}`;
};

export function cardHtml({ ref, answers, trial, as_of, expires }, code, origin) {
  const rows = Object.entries({ ...QUESTIONS, ...RENT_QUESTIONS }).map(([key, [label]]) => {
    const said = saidOf(key, answers[key]);
    if (!said) return '';
    const [german, english] = said;
    return `
    <div class="q${key === 'exception' ? ' long' : ''}">
      <dt lang="en">${ENGLISH[key][0]}<span class="en" lang="de">${label}</span></dt>
      <dd lang="en">${english}${key === 'built' ? '' : `<span class="en" lang="de">${german}</span>`}</dd>
    </div>`;
  }).join('');
  return `
    <h1><span lang="en">Listing</span> ${esc(ref)}</h1>
    <p class="kind"><span lang="en">${trial ? 'trial card, not a real owner' : 'by message, not checked'}</span>
      <span class="en" lang="de">${trial ? 'Probekarte, nicht von einer echten Vermieterin' : 'per Nachricht, nicht geprüft'}</span></p>
    <dl class="said">${rows}</dl>
    ${lines(
    `Answered on ${at(as_of, 'en-GB', 'at')}. This card ends on ${at(expires, 'en-GB', 'at')}.`,
    `Beantwortet am ${at(as_of, 'de-DE', 'um')}. Die Karte endet am ${at(expires, 'de-DE', 'um')}.`,
  )}
    ${shareHtml(cardLink(origin, code, ref))}
    <details>
      <summary><span lang="en">Is this your card? Delete it</span> <span class="en" lang="de">Ist das Ihre Karte? Karte löschen</span></summary>
      <label class="number"><b lang="en">Your private address</b>
        <span class="en" lang="de">Ihre private Adresse, die Sie beim Erstellen bekommen haben</span>
        <input id="key" autocomplete="off" maxlength="200"></label>
      <button id="delete" class="big quiet" type="button">${both('Delete this card', 'Diese Karte löschen')}</button>
      <div id="deleted" role="status"></div>
    </details>`;
}

export function start({ document, location, fetch, copy = toClipboard }) {
  const $ = (id) => document.getElementById(id);
  const { code } = $('card').dataset;
  const show = (markup) => {
    $('result').innerHTML = markup;
    $('result').hidden = false;
  };
  // Nothing about the card stays when there is none, or none any more.
  const end = (markup) => {
    $('ask').hidden = true;
    $('agents').hidden = true;
    show(markup);
  };
  const again = (en, de, ref) => {
    $('listing').value = ref;
    $('ask').hidden = false;
    show(lines(en, de));
  };

  async function open(typed, fromForm) {
    // Spaces between digits are grouping, as on the owner's page.
    const ref = /^[\d\s]+$/.test(typed) ? typed.replace(/\s/g, '') : typed.trim();
    if (!LISTING.test(ref)) {
      // A slip in the form is put right there. A link with such a number is a wrong link, like any other.
      if (!fromForm) return end(NO_CARD);
      return again('Type the listing number as it stands in the listing, for example WS-103.',
        'Tippen Sie die Inseratsnummer so ein, wie sie im Inserat steht, zum Beispiel WS-103.', typed);
    }
    try {
      const response = await fetch(`/c/${code}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref }),
      });
      if (response.status === 429) {
        return again('Too many cards read from this address today. Please try again tomorrow.', 'Heute wurden von diesem Anschluss zu viele Karten gelesen. Bitte versuchen Sie es morgen wieder.', ref);
      }
      if (!response.ok) throw new Error(`the card page answered ${response.status}`);
      const card = await response.json();
      if (!card.known) return end(NO_CARD);
      $('ask').hidden = true;
      $('call').textContent = callText(code, card.ref);
      return show(cardHtml(card, code, location.origin));
    } catch {
      return again('That did not work. Please try again.', 'Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.', ref);
    }
  }

  let busy = false;
  async function remove() {
    if (busy) return;
    const key = $('key').value.trim().match(/(?:^|[#&]key=)([0-9a-f]{32})(?=&|$)/)?.[1];
    const refused = () => { $('deleted').innerHTML = lines('This is not the private address of this card.', 'Das ist nicht die private Adresse dieser Karte.'); };
    if (!key) return refused();
    busy = true;
    try {
      const response = await fetch(`/api/cards/${code}`, { method: 'DELETE', headers: { 'X-Edit-Key': key } });
      if (response.status === 404) refused();
      else if (!response.ok) throw new Error(`the card store answered ${response.status}`);
      else end(lines('The card is deleted.', 'Die Karte ist gelöscht.'));
    } catch {
      $('deleted').innerHTML = lines('The card is not deleted. Please try again.', 'Die Karte ist nicht gelöscht. Bitte versuchen Sie es noch einmal.');
    }
    busy = false;
  }

  wireCopy($('result'), copy);
  $('result').addEventListener('click', (event) => { if (event.target.closest('#delete')) remove(); });
  $('ask').addEventListener('submit', (event) => {
    event.preventDefault();
    open($('listing').value, true);
  });

  let hash = location.hash.slice(1);
  try { hash = decodeURIComponent(hash); } catch { /* then it is no number either */ }
  if (hash) open(hash);
  else $('ask').hidden = false;
}

if (globalThis.document) {
  start({ document: globalThis.document, location: globalThis.location, fetch: (...args) => globalThis.fetch(...args) });
  globalThis.addEventListener?.('hashchange', () => globalThis.location.reload());
}
