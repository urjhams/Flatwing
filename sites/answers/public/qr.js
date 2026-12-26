// The QR code of a card's link: byte mode, error correction level M, versions 1 to 6 (up to 106 bytes).
// After ISO/IEC 18004. Text that does not fit is refused, never cut.

// Per version: [error correction bytes per block, blocks, data bytes per block].
const VERSIONS = [[10, 1, 16], [16, 1, 28], [26, 1, 44], [18, 2, 32], [24, 2, 43], [16, 4, 27]];

const MASKS = [
  (y, x) => (y + x) % 2 === 0,
  (y) => y % 2 === 0,
  (y, x) => x % 3 === 0,
  (y, x) => (y + x) % 3 === 0,
  (y, x) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (y, x) => ((y * x) % 2) + ((y * x) % 3) === 0,
  (y, x) => (((y * x) % 2) + ((y * x) % 3)) % 2 === 0,
  (y, x) => (((y + x) % 2) + ((y * x) % 3)) % 2 === 0,
];

// Multiplication in GF(256) with the polynomial of the standard, 0x11d.
function times(a, b) {
  let product = 0;
  for (; b; b >>= 1) {
    if (b & 1) product ^= a;
    a = (a << 1) ^ (a & 128 ? 0x11d : 0);
  }
  return product;
}

/** The Reed-Solomon bytes of one block: the rest of a division by (x-1)(x-2)(x-4)... */
export function errorBytes(data, count) {
  let divisor = [1];
  for (let i = 0, root = 1; i < count; i++, root = times(root, 2)) {
    divisor = [...divisor, 0].map((c, k) => c ^ (k ? times(divisor[k - 1], root) : 0));
  }
  const rest = [...data, ...Array(count).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const lead = rest[i];
    divisor.forEach((c, k) => { rest[i + k] ^= times(c, lead); });
  }
  return rest.slice(data.length);
}

/** The 15 format bits for level M (its two bits are 00) and a mask. */
export function formatBits(mask) {
  let rest = mask << 10;
  for (let bit = 14; bit >= 10; bit--) if (rest & (1 << bit)) rest ^= 0x537 << (bit - 10);
  return ((mask << 10) | rest) ^ 0x5412;
}

// The text as one row of bits: data, padding and error correction, the blocks interleaved.
function bitsOf(bytes, [errors, blocks, size]) {
  const bits = [0, 1, 0, 0]; // byte mode
  const push = (byte) => { for (let i = 7; i >= 0; i--) bits.push((byte >> i) & 1); };
  push(bytes.length);
  bytes.forEach(push);
  bits.push(0, 0, 0, 0); // the end mark, which also fills the last byte
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < blocks * size; pad ^= 0xec ^ 0x11) data.push(pad);

  const parts = Array.from({ length: blocks }, (_, b) => data.slice(b * size, (b + 1) * size));
  const checks = parts.map((part) => errorBytes(part, errors));
  bits.length = 0;
  for (let i = 0; i < size; i++) for (const part of parts) push(part[i]);
  for (let i = 0; i < errors; i++) for (const check of checks) push(check[i]);
  return bits;
}

// The fixed patterns. null is a module that is still free for data.
function frame(n) {
  const grid = Array.from({ length: n }, () => Array(n).fill(null));
  const square = (cy, cx, reach, dark) => {
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        if (grid[cy + y]?.[cx + x] !== undefined) grid[cy + y][cx + x] = dark(Math.max(Math.abs(y), Math.abs(x)));
      }
    }
  };
  for (let i = 0; i < n; i++) grid[6][i] = grid[i][6] = (i + 1) % 2;
  for (const [y, x] of [[3, 3], [3, n - 4], [n - 4, 3]]) square(y, x, 4, (d) => Number(d !== 2 && d !== 4));
  if (n > 21) square(n - 7, n - 7, 2, (d) => Number(d !== 1)); // one is enough up to version 6
  return grid;
}

function writeFormat(grid, mask) {
  const n = grid.length;
  const bits = [...formatBits(mask).toString(2).padStart(15, '0')].map(Number);
  const first = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  bits.forEach((bit, i) => {
    grid[first[i][0]][first[i][1]] = bit;
    if (i < 7) grid[n - 1 - i][8] = bit;
    else grid[8][n - 15 + i] = bit;
  });
  grid[n - 8][8] = 1; // always dark
}

// How hard a symbol is to read, by the four rules of the standard. Lower is better.
function penalty(grid) {
  const n = grid.length;
  const lines = [...grid, ...grid.map((_, x) => grid.map((r) => r[x]))].map((line) => line.join(''));
  let score = 0;
  for (const line of lines) {
    for (const [run] of line.matchAll(/0{5,}|1{5,}/g)) score += run.length - 2;
    for (const like of ['10111010000', '00001011101']) {
      for (let at = line.indexOf(like); at >= 0; at = line.indexOf(like, at + 1)) score += 40;
    }
  }
  for (let y = 1; y < n; y++) {
    for (let x = 1; x < n; x++) {
      if (new Set([grid[y][x], grid[y - 1][x], grid[y][x - 1], grid[y - 1][x - 1]]).size === 1) score += 3;
    }
  }
  const dark = (grid.flat().filter(Boolean).length * 100) / (n * n);
  return score + 10 * Math.floor(Math.abs(dark - 50) / 5);
}

/** The symbol as rows of "0" and "1" (1 is dark), without the border. */
export function qrRows(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const index = VERSIONS.findIndex(([, blocks, size]) => bytes.length <= blocks * size - 2);
  if (index < 0) throw new RangeError('This text is too long for the QR code.');
  const n = 21 + 4 * index;
  const fixed = frame(n);
  writeFormat(fixed, 0); // keeps its places free of data
  const bits = bitsOf(bytes, VERSIONS[index]);

  // Data runs in columns of two, from the right, up and down in turn, around the timing column.
  const path = [];
  let up = true;
  for (let right = n - 1; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < n; i++) {
      const y = up ? n - 1 - i : i;
      for (const x of [right, right - 1]) if (fixed[y][x] === null) path.push([y, x]);
    }
  }
  const symbols = MASKS.map((masked, mask) => {
    const grid = fixed.map((line) => [...line]);
    path.forEach(([y, x], i) => { grid[y][x] = (bits[i] ?? 0) ^ Number(masked(y, x)); });
    writeFormat(grid, mask);
    return { grid, score: penalty(grid) };
  });
  const best = symbols.reduce((a, b) => (b.score < a.score ? b : a));
  return best.grid.map((line) => line.join(''));
}

/** The symbol as inline SVG, with the quiet border of four modules. */
export function qrSvg(text) {
  const rows = qrRows(text);
  const size = rows.length + 8;
  const dark = rows.flatMap((line, y) => [...line].map((c, x) => (c === '1' ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('');
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="QR-Code" shape-rendering="crispEdges">`
    + `<path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="#111318" d="${dark}"/></svg>`;
}
