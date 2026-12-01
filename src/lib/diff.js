// Line diff using the longest common subsequence, after trimming the shared start and end.
// Returns [{ type: 'same' | 'add' | 'del', text, a, b }] where a/b are 1-based line numbers.

const MAX_CELLS = 25_000_000; // about 5000 × 5000 changed lines

export function splitLines(text, { ignoreWhitespace = false, ignoreCase = false } = {}) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const key = (l) => {
    let k = l;
    if (ignoreWhitespace) k = k.replace(/\s+/g, ' ').trim();
    if (ignoreCase) k = k.toLowerCase();
    return k;
  };
  return { lines, keys: lines.map(key) };
}

export function diffLines(left, right, opts = {}) {
  const A = splitLines(left, opts), B = splitLines(right, opts);
  const a = A.keys, b = B.keys;
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const n = endA - start, m = endB - start;
  if (n * m > MAX_CELLS) throw new Error('These texts are too different and too long to compare in the browser. Try comparing smaller parts.');

  // LCS lengths, bottom-up, over the changed middle only.
  const w = m + 1;
  const L = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      L[i * w + j] = a[start + i] === b[start + j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
    }
  }
  const out = [];
  for (let k = 0; k < start; k++) out.push({ type: 'same', text: B.lines[k], a: k + 1, b: k + 1 });
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[start + i] === b[start + j]) { out.push({ type: 'same', text: B.lines[start + j], a: start + i + 1, b: start + j + 1 }); i++; j++; }
    else if (i < n && (j === m || L[(i + 1) * w + j] >= L[i * w + j + 1])) { out.push({ type: 'del', text: A.lines[start + i], a: start + i + 1, b: null }); i++; }
    else { out.push({ type: 'add', text: B.lines[start + j], a: null, b: start + j + 1 }); j++; }
  }
  for (let k = 0; k < a.length - endA; k++) out.push({ type: 'same', text: B.lines[endB + k], a: endA + k + 1, b: endB + k + 1 });
  return out;
}

export function diffStats(rows) {
  return { added: rows.filter((r) => r.type === 'add').length, removed: rows.filter((r) => r.type === 'del').length };
}

/** Unified-diff text, for copying. */
export function toUnified(rows, { context = 3 } = {}) {
  const keep = rows.map((r, i) => r.type !== 'same' || rows.slice(Math.max(0, i - context), i + context + 1).some((x) => x.type !== 'same'));
  const lines = [];
  let skipped = false;
  rows.forEach((r, i) => {
    if (!keep[i]) { skipped = true; return; }
    if (skipped) { lines.push('@@'); skipped = false; }
    lines.push((r.type === 'add' ? '+' : r.type === 'del' ? '-' : ' ') + r.text);
  });
  return lines.join('\n');
}
