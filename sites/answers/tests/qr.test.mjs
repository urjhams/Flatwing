// The QR code of a card's link: public/qr.js against published worked examples, the standard's tables
// and symbols that macOS's own detector (CoreImage, CIDetectorTypeQRCode) read on 25 December 2026.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { errorBytes, formatBits, qrRows, qrSvg } from '../public/qr.js';

const bytes = (hex) => hex.split(' ').map((b) => parseInt(b, 16));

// BH-072
test('the error correction bytes equal two published worked examples', () => {
  // ISO/IEC 18004, the symbol encoding example: "01234567" as version 1-M.
  assert.deepEqual(
    [...errorBytes(bytes('10 20 0c 56 61 80 ec 11 ec 11 ec 11 ec 11 ec 11'), 10)],
    bytes('a5 24 d4 c1 ed 36 c7 87 2c 55'),
  );
  // Thonky.com, QR Code Tutorial, "Error Correction Coding": "HELLO WORLD" as version 1-M.
  assert.deepEqual(
    [...errorBytes([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10)],
    [196, 35, 39, 119, 235, 215, 231, 226, 93, 23],
  );
});

// BH-072
test('the format bits equal the table of the standard for level M', () => {
  // ISO/IEC 18004, the valid format information sequences: level M (00), masks 0 to 7.
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((mask) => formatBits(mask).toString(2).padStart(15, '0')), [
    '101010000010010', '101000100100101', '101111001111100', '101101101001011',
    '100010111111001', '100000011001110', '100111110010111', '100101010100000',
  ]);
});

// The most bytes each version holds at level M (ISO/IEC 18004, the capacity table).
const HOLDS = [14, 26, 42, 62, 84, 106];

// BH-072
test('each length gets the smallest version that holds it', () => {
  HOLDS.forEach((most, i) => {
    assert.equal(qrRows('a'.repeat(most)).length, 21 + 4 * i, `${most} bytes`);
    if (i) assert.equal(qrRows('a'.repeat(HOLDS[i - 1] + 1)).length, 21 + 4 * i, `${HOLDS[i - 1] + 1} bytes`);
  });
});

// BH-072
test('text that does not fit is refused, not cut, and bytes count, not letters', () => {
  assert.throws(() => qrRows('a'.repeat(107)), RangeError);
  assert.throws(() => qrSvg('a'.repeat(107)), RangeError);
  assert.throws(() => qrRows('ü'.repeat(54)), RangeError); // 108 bytes
  assert.equal(qrRows('ü'.repeat(53)).length, 41);
});

// BH-072
test('every version has its finders, timing lines, alignment square and dark module', () => {
  const finder = ['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111'];
  HOLDS.forEach((most, i) => {
    const rows = qrRows('a'.repeat(most));
    const n = rows.length;
    assert.ok(rows.every((r) => r.length === n && /^[01]+$/.test(r)));
    finder.forEach((line, y) => {
      assert.equal(rows[y].slice(0, 8), line + '0', `version ${i + 1}, top left`);
      assert.equal(rows[y].slice(n - 8), '0' + line, `version ${i + 1}, top right`);
      assert.equal(rows[n - 7 + y].slice(0, 8), line + '0', `version ${i + 1}, bottom left`);
    });
    for (let k = 8; k < n - 8; k++) {
      assert.equal(Number(rows[6][k]), (k + 1) % 2);
      assert.equal(Number(rows[k][6]), (k + 1) % 2);
    }
    assert.equal(rows[n - 8][8], '1', 'the dark module');
    if (i) { // version 1 has no alignment square
      const square = ['11111', '10001', '10101', '10001', '11111'];
      square.forEach((line, y) => assert.equal(rows[n - 9 + y].slice(n - 9, n - 4), line, `version ${i + 1}`));
    }
  });
});

// BH-072
test('both copies of the format bits name the same mask, at level M', () => {
  for (const most of HOLDS) {
    const rows = qrRows('b'.repeat(most));
    const n = rows.length;
    let first = '';
    for (const x of [0, 1, 2, 3, 4, 5, 7, 8]) first += rows[8][x];
    for (const y of [7, 5, 4, 3, 2, 1, 0]) first += rows[y][8];
    let second = '';
    for (let k = 1; k <= 7; k++) second += rows[n - k][8];
    for (let k = 8; k >= 1; k--) second += rows[8][n - k];
    assert.equal(first, second);
    assert.ok([0, 1, 2, 3, 4, 5, 6, 7].some((mask) => formatBits(mask) === parseInt(first, 2)), first);
  }
});

// BH-072
test('the three symbols that a real reader read come out the same', () => {
  const fixtures = JSON.parse(readFileSync(new URL('fixtures/qr_read_by_macos.json', import.meta.url), 'utf8'));
  assert.equal(fixtures.length, 3);
  for (const { text, rows } of fixtures) assert.deepEqual(qrRows(text), rows, text);
});

// BH-072
test('the picture is one inline SVG with a quiet border of four, and repeats no text', () => {
  const link = 'https://answers.example/c/FW-7K2M#WS-103';
  const svg = qrSvg(link);
  const n = qrRows(link).length;
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.includes(`viewBox="0 0 ${n + 8} ${n + 8}"`));
  assert.match(svg, /role="img" aria-label="[^"]+"/);
  assert.doesNotMatch(svg, /<script|style=|FW-7K2M/);
  const dark = [...svg.matchAll(/M([0-9]+) ([0-9]+)h1v1h-1z/g)].map((m) => `${m[2] - 4},${m[1] - 4}`);
  const expected = qrRows(link).flatMap((r, y) => [...r].flatMap((c, x) => (c === '1' ? [`${y},${x}`] : [])));
  assert.deepEqual(dark, expected);
});
