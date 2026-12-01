// Regex matching and replacing. Runs inside a Web Worker in the browser (src/workers/regex.js),
// so a pattern that backtracks forever can be stopped without freezing the page.

export const MAX_MATCHES = 1000;

export function runRegex({ pattern, flags = 'g', text = '', replace = null }) {
  let re;
  try { re = new RegExp(pattern, flags.includes('d') ? flags : flags + 'd'); } catch (e) {
    return { ok: false, error: String(e.message).replace(/^Invalid regular expression: /, '') };
  }
  const matches = [];
  if (pattern === '') return { ok: true, matches, replaced: replace == null ? null : text, truncated: false };
  if (re.global || re.sticky) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) && matches.length < MAX_MATCHES) {
      matches.push(shape(m));
      if (m[0] === '') re.lastIndex += re.unicode || re.unicodeSets ? (text.codePointAt(re.lastIndex) > 0xffff ? 2 : 1) : 1;
    }
  } else {
    const m = re.exec(text);
    if (m) matches.push(shape(m));
  }
  let replaced = null;
  if (replace != null) replaced = text.replace(new RegExp(pattern, flags), replace);
  return { ok: true, matches, replaced, truncated: matches.length >= MAX_MATCHES };
}

function shape(m) {
  return {
    index: m.index,
    end: m.index + m[0].length,
    text: m[0],
    groups: m.slice(1).map((g, i) => ({ n: i + 1, text: g ?? null, span: m.indices?.[i + 1] ?? null })),
    named: m.groups ? Object.entries(m.groups).map(([k, v]) => ({ name: k, text: v ?? null })) : [],
  };
}
