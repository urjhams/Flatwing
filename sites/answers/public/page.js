// The page for owners (PA-06), and the trial form for a sample flat (#trial=WS-103).
import { CONSENT_VERSION, ENGLISH, FIRST_YEAR, QUESTIONS, RENT_HEADING, RENT_QUESTIONS, TRIAL_CONSENT_VERSION, TRIAL_FLATS, isBuiltYear } from './questions.js';
import { flatwingAddress } from './flatwing.js';
import { both, cardLink, lines, shareHtml, toClipboard, wireCopy } from './share.js';

const LISTING = /^[A-Za-z0-9-]{4,20}$/; // as the function checks it
const FAILED = {
  404: 'Zu dieser privaten Adresse gibt es keine Karte mehr.',
  429: 'Heute kamen zu viele Karten von diesem Anschluss. Bitte versuchen Sie es morgen wieder.',
};
const OTHER = 'Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.';
const FAILED_ENGLISH = {
  404: 'There is no card for this private address any more.',
  429: 'Too many cards came from this connection today. Please try again tomorrow.',
};
const OTHER_ENGLISH = 'That did not work. Please try again.';

// A phone is scrolled down to the button that made the card. What came is read from its heading: the page goes to its
// top, where the code and the way back stand, and the keyboard goes to the heading. The QR code is below, under "More".
function lookAt(result) {
  const heading = result.querySelector?.('h2');
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  result.scrollIntoView({ block: 'start' });
}

// What the trial form says in place of the normal form. English first, because visitors of Flatwing read it.
function showTrial($, listing) {
  $('intro').innerHTML = `
    <p class="kind"><span lang="en">Trial</span> <span lang="de">(Probe)</span></p>
    <h1 lang="en">Answer as the owner of a sample flat</h1>
    <p class="en" lang="de">Antworten Sie wie die Vermieterin einer Musterwohnung.</p>
    <p class="flat"><b lang="en">Sample flat in ${TRIAL_FLATS[listing]}</b> ${listing}</p>`;
  $('number').hidden = true;
  // What is stored, for how long, who sees it and how to delete it sooner, right at the switch.
  $('terms').innerHTML = `
    <b lang="en">Trial card for a sample flat <span lang="de">(Probekarte)</span></b>
    <span class="terms" lang="en">Code and number show it for one day.</span>
    <span class="terms" lang="en">The private address deletes the card.</span>
    <span class="terms" lang="en">Stored: number, answers, time. Name and address are not.</span>
    <span class="en" lang="de">Code und Nummer zeigen es einen Tag.</span>
    <span class="en" lang="de">Die private Adresse löscht die Karte.</span>
    <span class="en" lang="de">Gespeichert: Nummer, Antworten, Uhrzeit. Name und Adresse nicht.</span>`;
  $('stored').innerHTML = 'What is stored <span lang="de">/ Was gespeichert wird</span>';
  $('full').innerHTML = lines(
    'The sample number, the answers and the time are stored for one day, and anyone who has the code and the listing number can see them. To delete them sooner, use the private address, shown once after the card is made.',
    'Musternummer, Antworten und Uhrzeit werden einen Tag lang gespeichert, und sehen kann sie, wer Code und Inseratsnummer hat. Früher löschen geht mit der privaten Adresse, die nur einmal nach dem Erstellen erscheint.',
  );
  $('make').innerHTML = both('Make the trial card', 'Probekarte erstellen');
  $('delete').innerHTML = both('Delete the card', 'Karte löschen');
  $('about').innerHTML = lines(
    'We store the number of the sample flat, your answers, your consent with its time and the end date. No name and no address. Against misuse we count the calls of a day with a checksum of the IP address.',
    'Gespeichert werden die Nummer der Musterwohnung, Ihre Antworten, Ihre Zustimmung mit Uhrzeit und das Enddatum. Kein Name und keine Adresse. Gegen Missbrauch zählen wir die Aufrufe eines Tages mit einer Prüfsumme der IP-Adresse.',
  );
}

// One question with its answers. The large words are German on the normal form and English on a trial.
// The long answers of a list stand under each other, and each in both languages.
function question(key, trial) {
  const german = QUESTIONS[key] ?? RENT_QUESTIONS[key];
  const [[label, words], [small, smallWords]] = trial ? [ENGLISH[key], german] : [german, ENGLISH[key]];
  const [lang, other] = trial ? ['en', 'de'] : ['de', 'en'];
  const list = key === 'exception';
  return `
    <div class="q${list ? ' long' : ''}" role="group" aria-label="${label}" lang="${lang}">
      <span><b>${label}</b><span class="en" lang="${other}">${small}</span></span>
      <span class="sw">${Object.entries(words).map(([code, word]) => `<button type="button" data-answer="${key}:${code}" aria-pressed="false">${word}${trial || list ? `<small lang="${other}">${smallWords[code]}</small>` : ''}</button>`).join('')}</span>
    </div>`;
}

// The optional block for the rent check, closed behind its heading until it is wanted. The year is typed into a number field, the only answer that is typed.
function rentBlock(trial) {
  const [lang, other] = trial ? ['en', 'de'] : ['de', 'en'];
  const [heading, small] = trial ? [...RENT_HEADING].reverse() : RENT_HEADING;
  const [label, smallLabel] = trial ? [ENGLISH.built[0], RENT_QUESTIONS.built[0]] : [RENT_QUESTIONS.built[0], ENGLISH.built[0]];
  const year = new Date().getFullYear();
  const hints = { de: `Vier Ziffern, von ${FIRST_YEAR} bis ${year}.`, en: `Four digits, from ${FIRST_YEAR} to ${year}.` };
  return `
    <details class="rentbox">
    <summary><h2 class="rent" lang="${lang}">${heading}<span class="en" lang="${other}">${small}</span><span class="count" id="rent-count"></span></h2></summary>
    <label class="number year" lang="${lang}"><b>${label}</b>
      <span class="en" lang="${other}">${smallLabel}</span>
      <input id="built" type="number" inputmode="numeric" min="${FIRST_YEAR}" max="${year}" step="1" autocomplete="off">
      <span class="en hint">${hints[lang]}</span></label>
    ${question('furnished', trial)}${question('exception', trial)}
    </details>`;
}

export function start({ document, location, fetch, copy = toClipboard }) {
  const $ = (id) => document.getElementById(id);
  // The private address: #code=FW-....&key=....
  const hash = new URLSearchParams(location.hash.slice(1));
  const card = /^FW-[0-9A-Z]{4}$/.test(hash.get('code')) && /^[0-9a-f]+$/.test(hash.get('key'))
    ? { code: hash.get('code'), key: hash.get('key') } : null;
  const trial = Object.hasOwn(TRIAL_FLATS, hash.get('trial') ?? '') ? hash.get('trial') : null;
  const answers = {};
  let busy = false;
  let badYear = false; // something stands in the year's field that is no year

  // Spaces between digits are grouping. Any other inner space may part a label from the number: then it is refused.
  const number = () => {
    if (trial) return trial;
    const typed = $('listing').value.trim();
    return /^[\d\s]+$/.test(typed) ? typed.replace(/\s/g, '') : typed;
  };
  // A closed block says in its heading what it holds, so that nothing is sent unseen, or what holds the button back.
  const rentSays = () => {
    const n = Object.keys(RENT_QUESTIONS).filter((key) => key in answers).length;
    let both = n ? [`${n} ${n > 1 ? 'Antworten' : 'Antwort'}`, `${n} ${n > 1 ? 'answers' : 'answer'}`] : null;
    if (badYear) both = ['Baujahr prüfen', 'Check the year'];
    return both ? (trial ? both.reverse() : both).join(' / ') : '';
  };
  const update = () => {
    const count = $('rent-count');
    if (count) count.textContent = rentSays();
    $('delete').disabled = busy;
    $('make').disabled = busy || badYear || !$('share').checked || !Object.keys(answers).length || !(card || LISTING.test(number()));
  };
  const show = (markup) => {
    $('result').innerHTML = markup;
    $('result').hidden = false;
  };

  if (trial) showTrial($, trial);
  // On a trial the heating comes first: together with "still free" it is what moves the order in Flatwing.
  const order = trial ? ['heat', 'offer', 'cats', 'side'] : Object.keys(QUESTIONS);
  $('questions').innerHTML = order.map((key) => question(key, trial)).join('') + rentBlock(trial);
  wireCopy($('result'), copy, !trial);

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
  $('questions').addEventListener('input', ({ target }) => {
    if (target.id !== 'built') return;
    const { value } = target;
    const year = /^\d{4}$/.test(value) && isBuiltYear(Number(value)) ? Number(value) : null;
    // A number field gives '' for what it cannot read, and says so apart.
    badYear = !year && (value !== '' || Boolean(target.validity?.badInput));
    if (year) answers.built = year;
    else delete answers.built;
    update();
  });
  for (const id of ['listing', 'share']) {
    $(id).addEventListener('input', update);
    $(id).addEventListener('change', update);
  }

  // Both languages on a trial, German on the normal page.
  const say = (en, de) => show(trial ? lines(en, de) : `<p>${de}</p>`);
  const failed = (status) => say(FAILED_ENGLISH[status] ?? OTHER_ENGLISH, FAILED[status] ?? OTHER);

  async function send(method, path, body, done) {
    busy = true;
    update();
    try {
      const response = await fetch(path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(card && { 'X-Edit-Key': card.key }) },
        body: body && JSON.stringify({ ...body, consent: true, consent_version: trial ? TRIAL_CONSENT_VERSION : CONSENT_VERSION }),
      });
      if (!response.ok) failed(response.status);
      else done(await response.json());
    } catch {
      failed();
    }
    busy = false;
    update();
  }

  $('make').addEventListener('click', () => {
    if ($('make').disabled) return;
    if (card) {
      send('PUT', `/api/cards/${card.code}`, { answers }, () => say('Saved. Your new answers count now.', 'Gespeichert. Ihre neuen Antworten gelten jetzt.'));
      return;
    }
    // Read once: the field stays open while the request runs.
    const listing = number();
    send('POST', '/api/cards', { listing, answers }, ({ code, private_address }) => {
      $('form').hidden = true;
      const share = shareHtml(cardLink(private_address.split('/#')[0], code, listing), !trial, true);
      const address = `<p class="address">${private_address.replaceAll('&', '&amp;')}</p>`;
      if (trial) {
        show(`
          <h2 lang="en">Your trial card is ready</h2>
          <p class="en" lang="de">Ihre Probekarte ist fertig</p>
          <p class="code">${code}</p>
          <p lang="en"><b>Trial. Gone in one day.</b></p>
          <p class="en" lang="de">Probe. Nach einem Tag weg.</p>
          <a class="big" href="${flatwingAddress(location.hostname)}#card=${code}">${both('Back to Flatwing and ask', 'Zurück zu Flatwing und fragen')}</a>
          ${lines('<b>Your private address to change or delete it sooner.</b> It is shown only now.', 'Ihre private Adresse, um sie früher zu ändern oder zu löschen. Sie wird nur jetzt angezeigt.')}
          ${address}
          ${share}`);
        lookAt($('result'));
        return;
      }
      show(`
        <p class="en">Fertig. Noch ein Schritt</p>
        <h2>Schreiben Sie diesen Code in den Chat, wenn jemand fragt:</h2>
        <p class="code">${code}</p>
        <p class="en" lang="en">Write this code in the chat to people who ask.</p>
        <p><b>Ihre private Adresse zum Ändern und Löschen.</b> Sie wird nur jetzt angezeigt, speichern Sie sie.</p>
        ${address}
        ${share}`);
      lookAt($('result'));
    });
  });

  $('delete').addEventListener('click', () => {
    if ($('delete').disabled) return;
    send('DELETE', `/api/cards/${card.code}`, undefined, () => {
      $('form').hidden = true;
      say('The card is deleted.', 'Die Karte ist gelöscht.');
    });
  });

  if (card) {
    $('number').hidden = true;
    $('delete').hidden = false;
    $('edit').hidden = false;
    $('edit').textContent = trial
      ? `You are changing your trial card ${card.code}. Tap all your answers again, they replace the old ones.`
      : `Sie ändern Ihre Karte ${card.code}. Tippen Sie alle Antworten neu an, sie ersetzen die alten.`;
    $('make').innerHTML = both('Save changes', 'Änderungen speichern', !trial);
  }
  update();
}

if (globalThis.document) {
  start({ document: globalThis.document, location: globalThis.location, fetch: (...args) => globalThis.fetch(...args) });
  // Opening the private address in the same tab only changes the part after #.
  globalThis.addEventListener?.('hashchange', () => globalThis.location.reload());
}
