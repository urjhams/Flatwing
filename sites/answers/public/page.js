// The page for owners (PA-06).
import { CONSENT_VERSION, QUESTIONS } from './questions.js';

const ENGLISH = { side: 'Bedroom', cats: 'Cat', offer: 'Still free', heat: 'Heating works' };
const LISTING = /^[A-Za-z0-9-]{4,20}$/; // as the function checks it
const FAILED = {
  404: 'Zu dieser privaten Adresse gibt es keine Karte mehr.',
  429: 'Heute kamen zu viele Karten von diesem Anschluss. Bitte versuchen Sie es morgen wieder.',
};
const OTHER = 'Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.';

export function start({ document, location, fetch }) {
  const $ = (id) => document.getElementById(id);
  // The private address: #code=FW-....&key=....
  const hash = new URLSearchParams(location.hash.slice(1));
  const card = /^FW-[0-9A-Z]{4}$/.test(hash.get('code')) && /^[0-9a-f]+$/.test(hash.get('key'))
    ? { code: hash.get('code'), key: hash.get('key') } : null;
  const answers = {};
  let busy = false;

  // Spaces between digits are grouping. Any other inner space may part a label from the number: then it is refused.
  const number = () => {
    const typed = $('listing').value.trim();
    return /^[\d\s]+$/.test(typed) ? typed.replace(/\s/g, '') : typed;
  };
  const update = () => {
    $('delete').disabled = busy;
    $('make').disabled = busy || !$('share').checked || !Object.keys(answers).length || !(card || LISTING.test(number()));
  };
  const show = (markup) => {
    $('result').innerHTML = markup;
    $('result').hidden = false;
  };

  $('questions').innerHTML = Object.entries(QUESTIONS).map(([key, [label, codes]]) => `
    <div class="q" role="group" aria-label="${label}">
      <span><b>${label}</b><span class="en" lang="en">${ENGLISH[key] ?? ''}</span></span>
      <span class="sw">${Object.entries(codes).map(([code, word]) => `<button type="button" data-answer="${key}:${code}" aria-pressed="false">${word}</button>`).join('')}</span>
    </div>`).join('');

  // A second tap takes an answer back.
  $('questions').addEventListener('click', (event) => {
    const button = event.target.closest('[data-answer]');
    if (!button) return;
    const [key, code] = button.dataset.answer.split(':');
    if (answers[key] === code) delete answers[key];
    else answers[key] = code;
    for (const b of button.parentElement?.querySelectorAll('[data-answer]') ?? [button]) {
      b.setAttribute('aria-pressed', String(b.dataset.answer === `${key}:${answers[key]}`));
    }
    update();
  });
  for (const id of ['listing', 'share']) {
    $(id).addEventListener('input', update);
    $(id).addEventListener('change', update);
  }

  async function send(method, path, body, done) {
    busy = true;
    update();
    try {
      const response = await fetch(path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(card && { 'X-Edit-Key': card.key }) },
        body: body && JSON.stringify({ ...body, consent: true, consent_version: CONSENT_VERSION }),
      });
      if (!response.ok) show(`<p>${FAILED[response.status] ?? OTHER}</p>`);
      else done(await response.json());
    } catch {
      show(`<p>${OTHER}</p>`);
    }
    busy = false;
    update();
  }

  $('make').addEventListener('click', () => {
    if ($('make').disabled) return;
    if (card) {
      send('PUT', `/api/cards/${card.code}`, { answers }, () => show('<p>Gespeichert. Ihre neuen Antworten gelten jetzt.</p>'));
      return;
    }
    send('POST', '/api/cards', { listing: number(), answers }, ({ code, private_address }) => {
      $('form').hidden = true;
      show(`
        <p class="en">Fertig. Noch ein Schritt</p>
        <h2>Schreiben Sie diesen Code in den Chat, wenn jemand fragt:</h2>
        <p class="code">${code}</p>
        <p>Ins Inserat gehört der Code nur, wenn das Portal das klar erlaubt.</p>
        <p class="en" lang="en">Write this code in the chat to people who ask. Put it into the listing itself only where the portal clearly allows it.</p>
        <p><b>Ihre private Adresse zum Ändern und Löschen.</b> Sie wird nur jetzt angezeigt, speichern Sie sie.</p>
        <p class="address">${private_address.replace('&', '&amp;')}</p>`);
    });
  });

  $('delete').addEventListener('click', () => {
    if ($('delete').disabled) return;
    send('DELETE', `/api/cards/${card.code}`, undefined, () => {
      $('form').hidden = true;
      show('<p>Die Karte ist gelöscht.</p>');
    });
  });

  if (card) {
    $('number').hidden = true;
    $('delete').hidden = false;
    $('edit').hidden = false;
    $('edit').textContent = `Sie ändern Ihre Karte ${card.code}. Tippen Sie alle Antworten neu an, sie ersetzen die alten.`;
    $('make').innerHTML = 'Änderungen speichern<small lang="en">Save changes</small>';
  }
  update();
}

if (globalThis.document) {
  start({ document: globalThis.document, location: globalThis.location, fetch: (...args) => globalThis.fetch(...args) });
  // Opening the private address in the same tab only changes the part after #.
  globalThis.addEventListener?.('hashchange', () => globalThis.location.reload());
}
