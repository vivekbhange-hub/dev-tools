// UUIDs, hashes (MD5 hand-written, SHA via WebCrypto), timestamps, case conversion and lorem ipsum.

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

// ---- UUIDs ----
export function uuidV4() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const b = rand(16);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  return fmtUuid(b);
}

/** UUID v7: 48-bit Unix milliseconds, then random bits. Sorts by creation time. */
export function uuidV7(ms = Date.now()) {
  const b = rand(16);
  let t = BigInt(ms);
  for (let i = 5; i >= 0; i--) { b[i] = Number(t & 0xffn); t >>= 8n; }
  b[6] = (b[6] & 0x0f) | 0x70; b[8] = (b[8] & 0x3f) | 0x80;
  return fmtUuid(b);
}
const fmtUuid = (b) => { const h = hex(b); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };

export function inspectUuid(s) {
  const m = String(s).trim().toLowerCase().match(/^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f])([0-9a-f]{3})-([89ab])([0-9a-f]{3})-([0-9a-f]{12})$/);
  if (!m) return null;
  const version = parseInt(m[3], 16);
  const out = { version };
  if (version === 7) out.time = new Date(parseInt(m[1] + m[2], 16)).toISOString();
  return out;
}

// ---- hashes ----
export async function sha(algo, bytes) {
  return hex(new Uint8Array(await globalThis.crypto.subtle.digest(algo, bytes)));
}

/** MD5 (RFC 1321). Only for checksums: MD5 is broken for security. */
export function md5(bytes) {
  const K = new Uint32Array(64), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0;
  const len = bytes.length;
  const total = ((len + 8) >>> 6) * 64 + 64;
  const buf = new Uint8Array(total);
  buf.set(bytes);
  buf[len] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(total - 8, (len * 8) >>> 0, true);
  dv.setUint32(total - 4, Math.floor(len / 0x20000000), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const M = new Uint32Array(16);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) M[i] = dv.getUint32(off + i * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D; D = C; C = B;
      const s = S[(i >> 4) * 4 + (i % 4)];
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16);
  const ov = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((v, i) => ov.setUint32(i * 4, v, true));
  return hex(out);
}

export async function allHashes(bytes) {
  const [s1, s256, s384, s512] = await Promise.all(['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'].map((a) => sha(a, bytes)));
  return { MD5: md5(bytes), 'SHA-1': s1, 'SHA-256': s256, 'SHA-384': s384, 'SHA-512': s512 };
}

// ---- timestamps ----
/**
 * Reads "1735689600", "1735689600000", an ISO date or most date strings.
 * Numbers with 11+ digits are taken as milliseconds (unit: 'auto' | 's' | 'ms').
 */
export function parseTime(input, unit = 'auto') {
  const s = String(input).trim();
  if (!s) throw new Error('Type a timestamp or a date.');
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    const ms = unit === 'ms' ? n : unit === 's' ? n * 1000 : Math.abs(n) >= 1e11 ? n : n * 1000;
    const d = new Date(ms);
    if (isNaN(d)) throw new Error('That number is outside the range of dates.');
    return d;
  }
  const d = new Date(s);
  if (isNaN(d)) throw new Error('That date could not be read. Try a Unix timestamp or a date like 2026-12-01T09:30:00Z.');
  return d;
}

export function relative(d, now = Date.now()) {
  const diff = (d.getTime() - now) / 1000;
  const abs = Math.abs(diff);
  const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];
  for (const [u, s] of units) if (abs >= s || u === 'second') {
    const n = Math.round(abs / s);
    return n === 0 ? 'now' : diff < 0 ? `${n} ${u}${n === 1 ? '' : 's'} ago` : `in ${n} ${u}${n === 1 ? '' : 's'}`;
  }
}

export function timeFormats(d) {
  return {
    'Unix seconds': String(Math.floor(d.getTime() / 1000)),
    'Unix milliseconds': String(d.getTime()),
    'ISO 8601 (UTC)': d.toISOString(),
    'RFC 2822 / HTTP': d.toUTCString(),
  };
}

// ---- case conversion ----
export function words(text) {
  return String(text)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
export const CASES = {
  camelCase: (t) => words(t).map((w, i) => (i ? cap(w) : w.toLowerCase())).join(''),
  PascalCase: (t) => words(t).map(cap).join(''),
  snake_case: (t) => words(t).map((w) => w.toLowerCase()).join('_'),
  'kebab-case': (t) => words(t).map((w) => w.toLowerCase()).join('-'),
  CONSTANT_CASE: (t) => words(t).map((w) => w.toUpperCase()).join('_'),
  'dot.case': (t) => words(t).map((w) => w.toLowerCase()).join('.'),
  'Title Case': (t) => String(t).toLowerCase().replace(/(^|[\s\-_(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
  'Sentence case': (t) => String(t).toLowerCase().replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, (m) => m.toUpperCase()),
  lowercase: (t) => String(t).toLowerCase(),
  UPPERCASE: (t) => String(t).toUpperCase(),
};

// ---- lorem ipsum ----
const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt in culpa qui officia deserunt mollit anim id est laborum'.split(' ');

export function lorem({ unit = 'paragraphs', count = 3, startWithLorem = true, random = Math.random } = {}) {
  const pick = () => LOREM[Math.floor(random() * LOREM.length)];
  const sentence = (first) => {
    const n = 8 + Math.floor(random() * 10);
    const ws = first && startWithLorem ? LOREM.slice(0, Math.min(n, 8)) : [];
    while (ws.length < n) ws.push(pick());
    if (n > 10) ws[Math.floor(n / 2)] += ',';
    const s = ws.join(' ');
    return s.charAt(0).toUpperCase() + s.slice(1) + '.';
  };
  const paragraph = (first) => Array.from({ length: 4 + Math.floor(random() * 3) }, (_, i) => sentence(first && i === 0)).join(' ');
  count = Math.max(1, Math.min(Number(count) || 1, 200));
  if (unit === 'words') {
    const ws = startWithLorem ? LOREM.slice(0, Math.min(count, 2)) : [];
    while (ws.length < count) ws.push(pick());
    return ws.join(' ');
  }
  if (unit === 'sentences') return Array.from({ length: count }, (_, i) => sentence(i === 0)).join(' ');
  return Array.from({ length: count }, (_, i) => paragraph(i === 0)).join('\n\n');
}
