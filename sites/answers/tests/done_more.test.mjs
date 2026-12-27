// D-028 (27 December 2026): on the done screen of the answer card form, the QR code and the public link are under a
// closed "More" part. Everything else on the screen stays and nothing is lost. The card page /c/<code> stays as it is.
// And the reference folder names the approved screens with a phone and a desktop picture of each.
// No network: fetch is a stand-in, or the real function on the database stand-in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { onRequest } from '../functions/api/cards/[[path]].js';
import { cardHtml } from '../public/card.js';
import { qrSvg } from '../public/qr.js';
import { start } from '../public/page.js';
import { d1 } from './fake_d1.mjs';

const LIMIT = { timeout: 5000 };
const ORIGIN = 'https://answers.example';
const DASH = /\u{2014}/u; // the em dash

const plain = (markup) => markup.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
// The folding parts of a screen, and what stands on it without opening one.
const folds = (markup) => [...markup.matchAll(/<details\b([^>]*)>([\s\S]*?)<\/details>/g)].map((m) => ({ attributes: m[1], inside: m[2], whole: m[0] }));
const inSight = (markup) => markup.replace(/<details\b[^>]*>([\s\S]*?)<\/details>/g, (_, inside) => inside.match(/<summary\b[\s\S]*?<\/summary>/)?.[0] ?? '');
const summaryOf = (fold) => fold.inside.match(/^\s*<summary\b([^>]*)>([\s\S]*?)<\/summary>/);
const count = (markup, part) => markup.split(part).length - 1;

/** The page with one answer given and the switch on, and the card made. */
async function made({ hash = '', listing = '160384221', hostname = 'answers.example', fetch, copy = async () => {} } = {}) {
  const elements = new Map();
  const element = () => ({
    value: '', checked: false, disabled: false, hidden: false, innerHTML: '', textContent: '', listeners: {},
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
    fire(type, target = this) { for (const fn of this.listeners[type] ?? []) fn({ target, preventDefault() {} }); },
  });
  const $ = (id) => elements.get(id) ?? elements.set(id, element()).get(id);
  const store = d1();
  start({
    document: { getElementById: $ }, location: { hash, hostname }, copy,
    fetch: fetch ?? (async (path, init) => onRequest({ request: new Request(ORIGIN + path, init), env: { DB: store.db } })),
  });
  if (!hash.includes('trial=')) $('listing').value = listing;
  $('share').checked = true;
  $('share').fire('change');
  const button = { dataset: { answer: 'heat:no' }, setAttribute() {}, closest: () => button };
  $('questions').fire('click', button);
  $('make').fire('click');
  for (const end = performance.now() + 2000; !$('result').innerHTML && performance.now() < end;) await nextTurn();
  assert.ok($('result').innerHTML, 'no done screen');
  const markup = $('result').innerHTML;
  const number = new URLSearchParams(hash.slice(1)).get('trial') ?? listing.replace(/\s/g, '');
  const code = markup.match(/<p class="code">([^<]+)<\/p>/)?.[1];
  return { $, markup, code, link: `${ORIGIN}/c/${code}#${number.toUpperCase()}` };
}

// The trial flats, and the normal form with a number typed in the ways an owner types it.
const TRIALS = [{ hash: '#trial=WS-101' }, { hash: '#trial=WS-102' }, { hash: '#trial=WS-103' }];
const OWNERS = [{ listing: '160384221' }, { listing: '160 384 221' }, { listing: 'ab-1234' }];
const EVERY = [...TRIALS, ...OWNERS];
const name = (how) => how.hash ?? `listing "${how.listing}"`;

// BH-072
test('every done screen has one "More" part, closed, that a tap or the keyboard opens', LIMIT, async () => {
  for (const how of EVERY) {
    const { markup } = await made(how);
    const parts = folds(markup);
    assert.equal(parts.length, 1, `${name(how)}: one folding part, not ${parts.length}`);
    assert.doesNotMatch(parts[0].attributes, /\bopen\b/, `${name(how)}: it is closed`);
    // A summary as the first child is what a browser opens with a tap, with Enter and with Space, with no script.
    const summary = summaryOf(parts[0]);
    assert.ok(summary, `${name(how)}: the part begins with its summary`);
    assert.doesNotMatch(summary[1], /tabindex="-|\bdisabled\b|\bhidden\b|data-copy/, name(how));
  }
});

// BH-072
test('the part is called "More" on a trial, English first, and "Mehr" on the owner form, German first', LIMIT, async () => {
  for (const how of EVERY) {
    const { markup } = await made(how);
    const words = plain(summaryOf(folds(markup)[0] ?? { inside: '' })?.[2] ?? '');
    assert.match(words, how.hash ? /^More\b.*\bMehr$/ : /^Mehr\b.*\bMore$/, `${name(how)}: "${words}"`);
  }
});

// BH-072
test('the QR code and the public link stand under "More" and nowhere in sight', LIMIT, async () => {
  for (const how of EVERY) {
    const { markup, link } = await made(how);
    const [part] = folds(markup);
    assert.ok(part, `${name(how)}: there is no closed part`);
    assert.ok(part.inside.includes(qrSvg(link)), `${name(how)}: the QR code of the card's link is inside`);
    assert.ok(part.inside.includes(`>${link}</p>`), `${name(how)}: the link to read and select is inside`);
    assert.equal(count(markup, '<svg'), 1, `${name(how)}: one QR code`);
    assert.equal(count(markup, `>${link}</p>`), 1, `${name(how)}: the link is written once`);
    assert.doesNotMatch(inSight(markup), /<svg/, name(how));
    assert.ok(!plain(inSight(markup)).includes(link), `${name(how)}: the link is written in sight`);
  }
});

// BH-072
test('a link too long for a QR code still stands under "More"', LIMIT, async () => {
  for (const host of [`${'a'.repeat(60)}.${'b'.repeat(60)}.example`, `${'c'.repeat(63)}.${'d'.repeat(63)}.${'e'.repeat(63)}.example`]) {
    for (const how of [TRIALS[0], OWNERS[0]]) {
      const fetch = async () => Response.json({ code: 'FW-2222', private_address: `https://${host}/#code=FW-2222&key=ab` }, { status: 201 });
      const { markup } = await made({ ...how, fetch });
      const link = `https://${host}/c/FW-2222#${how.hash ? 'WS-101' : '160384221'}`;
      const [part] = folds(markup);
      assert.ok(part, `${name(how)}: there is no closed part`);
      assert.doesNotMatch(markup, /<svg/);
      assert.ok(part.inside.includes(`>${link}</p>`), name(how));
      assert.ok(!plain(inSight(markup)).includes(link), name(how));
    }
  }
});

// BH-072
test('nothing is lost: the copy button still copies the link, and a refused copy says where the link is', LIMIT, async () => {
  for (const how of [...TRIALS.slice(2), OWNERS[0]]) {
    for (const refused of [false, true]) {
      const copied = [];
      const copy = async (text) => { if (refused) throw new Error('refused'); copied.push(text); };
      const { $, markup, link } = await made({ ...how, copy });
      assert.equal(count(markup, `data-copy="${link}"`), 1, `${name(how)}: one copy button`);
      const [part] = folds(markup);
      assert.ok(part, `${name(how)}: there is no closed part`);
      const button = { dataset: { copy: link }, innerHTML: '', closest: (what) => (what === '[data-copy]' ? button : null) };
      $('result').fire('click', button);
      for (const end = performance.now() + 2000; !button.innerHTML && performance.now() < end;) await nextTurn();
      if (!refused) {
        assert.deepEqual(copied, [link]);
        assert.match(button.innerHTML, how.hash ? /Copied/ : /Kopiert/);
        continue;
      }
      // "The link above" is true only for a button that stands with the link, under it. A button in sight has to
      // send the owner to "More".
      const withLink = part.inside.indexOf(`>${link}</p>`) < part.inside.indexOf(`data-copy="${link}"`) && part.inside.includes('data-copy=');
      const says = plain(button.innerHTML);
      if (withLink) assert.match(says, how.hash ? /Not copied.*link/ : /Nicht kopiert.*Link/, name(how));
      else assert.match(says, how.hash ? /\bMore\b/ : /\bMehr\b/, `${name(how)}: the link is under "More", but the button says "${says}"`);
    }
  }
});

// BH-070
// BH-072
test('everything else on the done screen stays in sight', LIMIT, async () => {
  for (const how of EVERY) {
    const { markup, code } = await made(how);
    const seen = inSight(markup);
    assert.equal(folds(markup).length, 1, `${name(how)}: the closed part`);
    assert.ok(seen.includes(`<p class="code">${code}</p>`), `${name(how)}: the code`);
    assert.match(seen, /<p class="address">[^<]*#code=[^<]*key=[0-9a-f]+[^<]*<\/p>/, `${name(how)}: the private address`);
    assert.match(plain(seen), /only where the portal clearly allows it/, `${name(how)}: the portal rule, which also covers the code`);
    assert.match(plain(seen), /nur dann ins Inserat, wenn das Portal das klar erlaubt/, name(how));
    if (how.hash) {
      assert.match(plain(seen), /Your trial card is ready/);
      assert.match(plain(seen), /Trial\. Gone in one day\./);
      assert.match(plain(seen), /It is shown only now\./);
      assert.ok(seen.includes(`href="https://flatwing.pages.dev/#card=${code}"`), `${name(how)}: the way back`);
      assert.match(plain(seen), /Back to Flatwing and ask/);
    } else {
      assert.match(plain(seen), /Schreiben Sie diesen Code in den Chat/);
      assert.match(plain(seen), /Write this code in the chat to people who ask\./);
      assert.match(plain(seen), /Sie wird nur jetzt angezeigt/);
    }
    assert.doesNotMatch(markup, DASH, name(how));
  }
});

// BH-072
test('as today: each done screen holds the code, the private address, the link, its QR code and the copy button', LIMIT, async () => {
  for (const how of EVERY) {
    const { markup, code, link } = await made(how);
    assert.match(code, /^FW-[0-9A-Z]{4}$/, name(how));
    assert.ok(markup.includes(qrSvg(link)), name(how));
    assert.ok(markup.includes(`>${link}</p>`), name(how));
    assert.ok(markup.includes(`data-copy="${link}"`), name(how));
    const at = ['class="code"', 'key=', '<svg', `>${link}</p>`].map((part) => markup.indexOf(part));
    assert.ok(at.every((place, i) => place >= 0 && (i === 0 || place > at[i - 1])), `${name(how)}: ${at}`);
    assert.doesNotMatch(link, /key/);
  }
});

// BH-071
test('as today: the card page shows its link and QR code at once, and folds only the delete', () => {
  const card = { known: true, answers: { heat: 'no' }, as_of: '2026-12-25T12:00:00.000Z', expires: '2027-01-24T12:00:00.000Z' };
  for (const [ref, trial] of [['160384221', false], ['WS-103', true], ['ab-1234', false]]) {
    const markup = cardHtml({ ...card, ref, trial }, 'FW-7K2M', ORIGIN);
    const link = `${ORIGIN}/c/FW-7K2M#${ref.toUpperCase()}`;
    assert.ok(inSight(markup).includes(qrSvg(link)), ref);
    assert.ok(inSight(markup).includes(`>${link}</p>`), ref);
    assert.ok(inSight(markup).includes(`data-copy="${link}"`), ref);
    assert.equal(folds(markup).length, 1, ref);
    assert.match(plain(summaryOf(folds(markup)[0])[2]), /Delete it/);
  }
});

// BH-027
test('as today: a screen with no card to pass on has no "More" part', LIMIT, async () => {
  for (const status of [429, 500]) {
    for (const hash of ['', '#trial=WS-103']) {
      const { markup } = await made({ hash, fetch: async () => new Response('{}', { status }) });
      assert.doesNotMatch(markup, /<details|<svg|data-copy/, `${status} ${hash}`);
    }
  }
  for (const hash of ['#code=FW-7K2M&key=ab', '#code=FW-7K2M&key=ab&trial=WS-103']) {
    const { markup } = await made({ hash, fetch: async () => Response.json({}) });
    assert.match(markup, /Gespeichert/);
    assert.doesNotMatch(markup, /<details|<svg|data-copy/, hash);
  }
});

// --- The reference folder ---

const REFERENCE = new URL('../../../.product-studio/reference/', import.meta.url);
const readme = () => readFileSync(new URL('README.md', REFERENCE), 'utf8');
// The rows of the table: the stem of the pictures, and what the screen is.
const rows = () => [...readme().matchAll(/^\|\s*`?(\d\d_[a-z0-9_]+)`?\s*\|(.*)\|\s*$/gm)].map((m) => ({ stem: m[1], words: m[2] }));
const APPROVED = [
  ['the trial form', (w) => /trial form/i.test(w) && !/done screen/i.test(w)],
  ['its done screen', (w) => /done screen/i.test(w)],
  ['the card page /c/<code>', (w) => /card page/i.test(w) && w.includes('/c/') && !/done screen/i.test(w)],
  ['the landlords desk', (w) => /landlords.? desk/i.test(w) && !/404/.test(w)],
  ['the 404 page of the landlords desk', (w) => /404/.test(w)],
];
// Width and height from the header of a PNG.
function size(file) {
  const bytes = readFileSync(new URL(file, REFERENCE));
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file} is a PNG`);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

test('the reference names each approved screen, with a phone and a desktop picture of it', () => {
  const table = rows();
  const stems = new Set();
  for (const [screen, is] of APPROVED) {
    const found = table.filter((row) => is(row.words));
    assert.equal(found.length, 1, `one row for ${screen}, not ${found.length}`);
    const { stem } = found[0];
    assert.ok(Number(stem.slice(0, 2)) > 17, `${stem}: numbered after the screens of the prototype`);
    stems.add(stem);
    for (const [kind, width] of [['phone', 390], ['desktop', 1280]]) {
      const file = `${stem}-${kind}.png`;
      assert.ok(existsSync(new URL(file, REFERENCE)), `${file} is missing`);
      const [wide, high] = size(file);
      assert.equal(wide, width, `${file} is ${width} px wide`);
      assert.ok(high >= 500, `${file} shows a whole screen, ${high} px high`);
    }
  }
  assert.equal(stems.size, APPROVED.length, 'each screen has its own pictures');
  assert.equal(new Set(table.map((row) => row.stem.slice(0, 2))).size, table.length, 'no number twice');
});

test('the reference says where these pictures come from, who approved them, and which language stands first', () => {
  const text = readme().replace(/\s+/g, ' ');
  assert.match(text, /built sites?/i);
  assert.match(text, /approved by Quân on 27 December 2026/i);
  assert.match(text, /\bD-028\b/);
  const said = text.split(/(?<=[.!?])\s+|\s\|\s|\s- /);
  assert.ok(said.some((s) => /trial form/i.test(s) && /English first/i.test(s) && /(on purpose|wanted|intended)/i.test(s))
    || /Differences that are wanted.*trial form[^.]*English first/i.test(text), 'the trial form is English first on purpose');
  assert.match(text, /owner form[^.]*German first|German first[^.]*owner form/i);
  assert.doesNotMatch(readme(), DASH);
});

test('as today: the screens of the prototype stay in the reference, with their pictures', () => {
  const stems = rows().map((row) => row.stem).filter((stem) => Number(stem.slice(0, 2)) <= 17);
  assert.equal(stems.length, 17);
  for (const stem of stems) {
    for (const kind of ['phone', 'desktop']) assert.ok(existsSync(new URL(`${stem}-${kind}.jpg`, REFERENCE)), `${stem}-${kind}.jpg`);
  }
  assert.match(readme(), /prototype\/index\.html/);
  assert.match(readme(), /The product must read the code from the pasted listing\./);
});
