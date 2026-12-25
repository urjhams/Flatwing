// PA-06: the page for owners, German first, as the reference shows it.
//
// What the builder has to provide:
//   public/index.html   the page, with its styles (inline or a .css file next to it) and
//                       <script type="module" src="page.js">
//                       ids: listing (input for the number), questions (filled by the script), share (the
//                       consent checkbox), make (<button type="button">, disabled in the markup),
//                       delete (button, hidden in the markup), result (where the code appears)
//   public/page.js      start({ document, location, fetch }), and it calls itself when there is a document.
//                       In #questions one <button data-answer="key:code" aria-pressed="false"> per answer;
//                       one click listener on #questions. #listing and #share are read on 'input' or 'change'.
//                       Opened by the private address (#code=..&key=..), #make saves the changed answers
//                       and #delete deletes the card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../functions/api/cards/[[path]].js';
import { QUESTIONS } from '../public/questions.js';
import { start } from '../public/page.js';

const ORIGIN = 'https://answers.example';
const LISTING = '160384221'; // a sample number
const DASH = /\u{2014}/u; // the em dash
const file = (name) => new URL('../public/' + name.replace(/^\.?\//, ''), import.meta.url);
const html = readFileSync(file('index.html'), 'utf8');
const plain = (markup) => markup
  .replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/g, ' ')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ');
const text = plain(html);
const sentences = (s) => s.split(/(?<=[.!?:])\s+/);
const tag = (id) => html.match(new RegExp(`<[a-z]+\\b[^>]*\\bid="${id}"[^>]*>`))?.[0];
const has = (markup, attribute) => new RegExp(`\\s${attribute}(?=[\\s=/>])`).test(markup.replace(/"[^"]*"/g, '""'));

// The linked files of the page, which have to lie next to it.
const linked = [...html.matchAll(/<(?:link\b[^>]*\bhref|script\b[^>]*\bsrc)="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((name) => !/^(data:|https?:|\/\/)/.test(name));
const css = [
  ...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]),
  ...linked.filter((n) => n.endsWith('.css')).map((n) => readFileSync(file(n), 'utf8')),
].join('\n');

// Just enough of a DOM, built from the ids in index.html.
function fakeDocument() {
  const elements = new Map();
  const element = (markup) => {
    const listeners = {};
    return {
      disabled: has(markup, 'disabled'),
      checked: has(markup, 'checked'),
      hidden: has(markup, 'hidden'),
      value: '',
      innerHTML: '',
      textContent: '',
      dataset: {},
      addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
      setAttribute() {},
      removeAttribute() {},
      querySelectorAll: () => [],
      querySelector: () => null,
      focus() {},
      fire(type, target = this) {
        for (const fn of listeners[type] ?? []) fn({ type, target, currentTarget: this, preventDefault() {} });
      },
    };
  };
  return {
    getElementById(id) {
      const markup = tag(id);
      if (!markup) return null;
      if (!elements.has(id)) elements.set(id, element(markup));
      return elements.get(id);
    },
  };
}

// A small stand-in for D1 on node:sqlite, and a fetch that calls the real function.
function store() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const statement = (query, args = []) => ({
    bind: (...next) => statement(query, next),
    first: async (column) => {
      const row = sql.prepare(query).get(...args);
      return row ? (column ? row[column] : { ...row }) : null;
    },
    run: async () => ({ success: true, meta: { changes: Number(sql.prepare(query).run(...args).changes) } }),
  });
  const calls = [];
  const fetch = async (path, init = {}) => {
    calls.push({ method: init.method ?? 'GET', path: String(path) });
    return onRequest({ request: new Request(new URL(path, ORIGIN), init), env: { DB: { prepare: statement } } });
  };
  const cards = () => sql.prepare('SELECT * FROM cards').all().map((r) => ({ ...r }));
  return { calls, fetch, cards };
}

function open(server, hash = '') {
  const document = fakeDocument();
  start({ document, location: { origin: ORIGIN, hash, href: ORIGIN + '/' + hash }, fetch: server.fetch });
  const $ = (id) => {
    const found = document.getElementById(id);
    assert.ok(found, `index.html has no element with id="${id}"`);
    return found;
  };
  const change = (id, props) => {
    Object.assign($(id), props);
    $(id).fire('input');
    $(id).fire('change');
  };
  const answer = (value) => {
    const button = { dataset: { answer: value }, setAttribute() {}, closest: () => button };
    $('questions').fire('click', button);
  };
  const shown = () => plain($('result').innerHTML + ' ' + $('result').textContent).trim();
  return { $, change, answer, shown };
}

async function until(done, what) {
  const end = performance.now() + 2000; // real time, not a count of tries
  while (performance.now() < end) {
    if (done()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.fail(what);
}

// BH-027
test('the page is German, says what it is for and asks for the listing number and nothing about the person', () => {
  assert.match(html, /<html\b[^>]*\blang="de"/);
  assert.match(html, /<meta\b[^>]*name="viewport"[^>]*width=device-width/);
  assert.match(text, /Einmal antworten statt hundertmal/);
  assert.match(text, /(Inseratsnummer|Nummer (Ihres|Ihrer|des) (Inserats|Anzeige))/);
  assert.ok(tag('listing'), 'an input for the listing number');
  // No account, and no other field to type a person into.
  assert.deepEqual([...html.matchAll(/<(input|textarea|select)\b[^>]*>/g)].map((m) => m[0].match(/\bid="([^"]*)"/)?.[1]).sort(), ['listing', 'share']);
  assert.doesNotMatch(html, /type="(email|password|tel)"/);
  assert.doesNotMatch(text, /(Konto (erstellen|anlegen)|anmelden|registrieren|einloggen)/i);
  // It does not say who is asking, and it never says safe or checked owner.
  assert.doesNotMatch(text, /Flatwing/i);
  assert.doesNotMatch(text, /(\bsicher\b|\bsafe\b|verifiziert)/i);
  assert.doesNotMatch(text, DASH);
});

// BH-027
test('the page says what is stored, for how long, what is not stored, and how to change or delete it', () => {
  assert.match(text, /Leser meines Inserats dürfen das sehen/);
  assert.match(text, /30 Tage/);
  const stored = text.split(/(?<=[.!?])\s+/).filter((s) => /gespeichert|speichern/i.test(s)).join(' ');
  for (const word of [/Inseratsnummer|Nummer/, /Antworten/, /Zustimmung|Einwilligung/, /Enddatum|Ablaufdatum|Ende/]) {
    assert.match(stored, word, `the sentences about storing do not name ${word}: "${stored}"`);
  }
  assert.match(stored, /Name\b[^.]*Adresse[^.]*nicht|(nicht|kein|nie)[^.]*Name[^.]*Adresse/i);
  assert.match(text, /ändern/i);
  assert.match(text, /löschen/i);
  assert.match(text, /private[n]? (Adresse|Link)/i);
});

// BH-028
test('consent is off and the make button does not work in the markup', () => {
  assert.ok(tag('share'), 'a consent checkbox with id="share"');
  assert.match(tag('share'), /type="checkbox"/);
  assert.ok(!has(tag('share'), 'checked'), 'consent is off by default');
  assert.ok(tag('make'), 'a button with id="make"');
  assert.ok(has(tag('make'), 'disabled'), 'the make button starts disabled');
  assert.match(text, /Karte erstellen/);
  assert.ok(tag('delete') && has(tag('delete'), 'hidden'), 'no delete button before there is a card to delete');
});

// BH-028
test('the make button works only with consent, a listing number and an answer, and nothing is sent before', () => {
  const server = store();
  const page = open(server);
  for (const [key, [label, codes]] of Object.entries(QUESTIONS)) {
    const markup = page.$('questions').innerHTML;
    assert.ok(plain(markup).includes(label), `the question "${label}" is shown`);
    for (const code of Object.keys(codes)) assert.ok(markup.includes(`data-answer="${key}:${code}"`), `${key}:${code}`);
  }
  assert.doesNotMatch(page.$('questions').innerHTML, /aria-pressed="true"/, 'no answer is chosen for her');

  page.change('listing', { value: LISTING });
  page.answer('cats:yes');
  assert.equal(page.$('make').disabled, true, 'without consent');
  page.change('share', { checked: true });
  assert.equal(page.$('make').disabled, false, 'with consent, number and answer');
  page.change('share', { checked: false });
  assert.equal(page.$('make').disabled, true, 'consent taken back');

  const other = open(server);
  other.change('share', { checked: true });
  assert.equal(other.$('make').disabled, true, 'consent alone');
  other.answer('cats:yes');
  assert.equal(other.$('make').disabled, true, 'no listing number');
  assert.deepEqual(server.calls, []);
});

async function makeCard(server) {
  const page = open(server);
  page.change('listing', { value: LISTING });
  page.answer('cats:yes');
  page.answer('side:yard');
  page.change('share', { checked: true });
  page.$('make').fire('click');
  await until(() => /FW-[0-9A-Z]{4}/.test(page.shown()), 'no code appeared in #result');
  return page;
}

// BH-027
test('making the card shows the code, the private address once, and that the code goes into the chat', async () => {
  const server = store();
  const page = await makeCard(server);
  const [card] = server.cards();
  assert.equal(card.listing, LISTING);
  assert.deepEqual(JSON.parse(card.answers), { cats: 'yes', side: 'yard' });
  assert.equal(page.$('result').hidden, false);
  const shown = page.shown();
  assert.ok(shown.includes(card.code), 'the code');
  assert.match(shown, new RegExp(`${ORIGIN}/#code=${card.code}(&|&amp;)key=[0-9a-f]+`), 'the private address');
  assert.match(shown, /Chat/);
  assert.match(shown, /(nur (einmal|jetzt)|nur dieses (eine )?Mal)/i, 'the private address is shown once');
  assert.doesNotMatch(shown, DASH);
  // The listing only where the portal clearly allows it (decision of 23 December).
  for (const sentence of sentences(text + ' ' + shown)) {
    if (/Code/.test(sentence) && /(ins|in Ihr|in das|im|in Ihrem|in Ihre|in die) (Inserat\b|Anzeige(ntext)?\b)/i.test(sentence)) {
      assert.match(sentence, /(nur|nicht)\b/i, `tells her to put the code into the listing: "${sentence}"`);
    }
  }
});

// BH-027
test('the private address changes the answers and deletes the card', async () => {
  const server = store();
  const made = await makeCard(server);
  const hash = made.shown().match(/#code=FW-[0-9A-Z]{4}(?:&amp;|&)key=[0-9a-f]+/)[0].replace('&amp;', '&');

  const page = open(server, hash);
  assert.equal(page.$('delete').hidden, false);
  assert.equal(page.$('make').disabled, true, 'a change needs consent again');
  page.answer('cats:no');
  page.change('share', { checked: true });
  assert.equal(page.$('make').disabled, false, 'no listing number is needed for a change');
  page.$('make').fire('click');
  await until(() => JSON.parse(server.cards()[0].answers).cats === 'no', 'the change was not saved');
  assert.equal(server.cards().length, 1);

  page.$('delete').fire('click');
  await until(() => server.cards().length === 0, 'the card was not deleted');
  await until(() => /gelöscht/i.test(page.shown()), 'the page does not say that the card is deleted');
});

test('the page starts itself in a browser', async () => {
  assert.match(html, /<script\b[^>]*type="module"[^>]*src="(\.?\/)?page\.js"/);
  const document = fakeDocument();
  Object.assign(globalThis, { document, location: { origin: ORIGIN, hash: '', href: ORIGIN + '/' } });
  try {
    await import('../public/page.js?browser');
    assert.match(document.getElementById('questions')?.innerHTML ?? '', /data-answer=/);
  } finally {
    delete globalThis.document;
    delete globalThis.location;
  }
});

test('text is at least 14 px, reading text 17 px, nothing wider than 390 px, and no other host', () => {
  assert.ok(css.trim(), 'the page has styles');
  const sizes = [...css.matchAll(/\bfont(?:-size)?\s*:\s*([^;}]+)/g)]
    .map((m) => m[1].match(/(?<![\w.])(\d*\.?\d+)(px|rem|em|pt|%|vw)/))
    .filter(Boolean);
  assert.ok(sizes.length, 'font sizes are set');
  for (const [size, number, unit] of sizes) {
    assert.ok(unit === 'px' || unit === 'rem', `set font sizes in px or rem, not ${size}`);
    assert.ok(number * (unit === 'rem' ? 16 : 1) >= 14, `${size} is under 14 px`);
  }
  const body = css.match(/(?:^|[},\s])body\b[^{}]*\{([^}]*)\}/)?.[1] ?? '';
  const reading = body.match(/\bfont(?:-size)?\s*:[^;}]*?(\d*\.?\d+)(px|rem)/);
  assert.ok(reading && reading[1] * (reading[2] === 'rem' ? 16 : 1) >= 17, 'body text is at least 17 px');
  // Rules for wider screens only do not count.
  const narrow = css.replace(/@media[^{]*min-width[^{]*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '');
  for (const [rule, px] of narrow.matchAll(/(?<![\w-])(?:min-)?width\s*:\s*(\d+)px/g)) {
    assert.ok(Number(px) <= 390, `${rule} is cut off at 390 px`);
  }
  for (const name of linked) assert.ok(existsSync(file(name)), `${name} is missing`);
  const all = [html, css, ...linked.filter((n) => n.endsWith('.js')).map((n) => readFileSync(file(n), 'utf8'))].join('\n');
  assert.doesNotMatch(all, /(src=|href=|url\(|@import|from|fetch\()\s*["']?(https?:)?\/\/(?!www\.w3\.org)/);
});
