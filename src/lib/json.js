// JSON formatting with readable error positions. Pure functions; tested in Node.

/** Line and column (1-based) of a character offset. */
export function lineCol(text, offset) {
  let line = 1, col = 1;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text[i] === '\n') { line++; col = 1; } else col++;
  }
  return { line, col };
}

/**
 * Finds where JSON first goes wrong, with a plain-English reason. Browsers word JSON.parse errors
 * differently and newer ones leave the position out, so this small scanner finds it itself.
 */
export function locateError(text) {
  let i = 0;
  const n = text.length;
  const fail = (reason, at = i) => { throw { reason, at }; };
  const ws = () => { while (i < n && ' \t\n\r'.includes(text[i])) i++; };
  const describe = (c) => (c === undefined ? 'the end of the text' : `"${c}"`);
  const value = () => {
    ws();
    const c = text[i];
    if (c === '{') return object();
    if (c === '[') return array();
    if (c === '"') return string();
    if (c === '-' || (c >= '0' && c <= '9')) return number();
    for (const lit of ['true', 'false', 'null']) if (text.startsWith(lit, i)) { i += lit.length; return; }
    if (c === "'") fail('Strings must use double quotes ("), not single quotes.');
    if (c === undefined) fail('The JSON ends too early. Check for a missing closing bracket or quote.');
    fail(`Expected a value but found ${describe(c)}.`);
  };
  const string = () => {
    i++;
    while (i < n) {
      const c = text[i];
      if (c === '"') { i++; return; }
      if (c === '\\') { i += text[i + 1] === 'u' ? 6 : 2; continue; }
      if (c === '\n') fail('A string runs onto a new line. Close it with " or write the line break as \\n.');
      i++;
    }
    fail('A string is never closed. Check for a missing ".');
  };
  const number = () => {
    const m = text.slice(i).match(/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/);
    if (!m) fail('This number is not valid JSON.');
    i += m[0].length;
  };
  const object = () => {
    i++; ws();
    if (text[i] === '}') { i++; return; }
    for (;;) {
      ws();
      if (text[i] === '}') fail('There is a trailing comma before }. JSON does not allow it.');
      if (text[i] !== '"') fail(text[i] === "'" ? 'Keys must use double quotes ("), not single quotes.' : `Expected a key in double quotes but found ${describe(text[i])}.`);
      string(); ws();
      if (text[i] !== ':') fail(`Expected ":" after the key but found ${describe(text[i])}.`);
      i++; value(); ws();
      if (text[i] === ',') { i++; continue; }
      if (text[i] === '}') { i++; return; }
      fail(text[i] === undefined ? 'The JSON ends too early: an object is missing its closing }.' : `Expected "," or "}" but found ${describe(text[i])}.`);
    }
  };
  const array = () => {
    i++; ws();
    if (text[i] === ']') { i++; return; }
    for (;;) {
      ws();
      if (text[i] === ']') fail('There is a trailing comma before ]. JSON does not allow it.');
      value(); ws();
      if (text[i] === ',') { i++; continue; }
      if (text[i] === ']') { i++; return; }
      fail(text[i] === undefined ? 'The JSON ends too early: an array is missing its closing ].' : `Expected "," or "]" but found ${describe(text[i])}.`);
    }
  };
  try {
    value(); ws();
    if (i < n) fail(`Unexpected ${describe(text[i])} after the end of the JSON.`);
    return null;
  } catch (e) {
    if (e && typeof e.at === 'number') return { message: e.reason, ...lineCol(text, e.at) };
    throw e;
  }
}

/** Turns a JSON.parse error into { message, line, col }. */
export function explainError(text, err) {
  const found = locateError(text);
  if (found) return found;
  return { message: String(err?.message || err), line: null, col: null };
}

function sortDeep(v) {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortDeep(v[k])]));
  return v;
}

/**
 * mode: 'format' | 'minify'. indent: number of spaces or '\t'.
 * Returns { ok: true, output, stats } or { ok: false, error: { message, line, col } }.
 */
export function formatJson(text, { mode = 'format', indent = 2, sortKeys = false } = {}) {
  const src = String(text ?? '').replace(/^﻿/, '');
  if (!src.trim()) return { ok: false, error: { message: 'Paste some JSON first.', line: null, col: null } };
  let value;
  try { value = JSON.parse(src); } catch (e) { return { ok: false, error: explainError(src, e) }; }
  if (sortKeys) value = sortDeep(value);
  const output = mode === 'minify' ? JSON.stringify(value) : JSON.stringify(value, null, indent === 'tab' ? '\t' : Number(indent));
  return { ok: true, output, stats: stats(value) };
}

export function stats(value) {
  let keys = 0, depth = 0;
  const walk = (v, d) => {
    depth = Math.max(depth, d);
    if (Array.isArray(v)) v.forEach((x) => walk(x, d + 1));
    else if (v && typeof v === 'object') for (const k of Object.keys(v)) { keys++; walk(v[k], d + 1); }
  };
  walk(value, 0);
  const type = Array.isArray(value) ? `array of ${value.length}` : value === null ? 'null' : typeof value;
  return { type, keys, depth };
}
