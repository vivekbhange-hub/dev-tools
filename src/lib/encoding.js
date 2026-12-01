// Base64 (UTF-8 safe, standard and URL-safe) and URL encoding. Pure functions.

export function bytesToBase64(bytes, { urlSafe = false } = {}) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const b = btoa(s);
  return urlSafe ? b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b;
}

export function base64ToBytes(text) {
  const clean = String(text).trim().replace(/^data:[^,]*,/, '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (/[^A-Za-z0-9+/=]/.test(clean)) throw new Error('This is not valid Base64: it contains characters Base64 never uses.');
  const padded = clean + '==='.slice((clean.length + 3) % 4);
  let bin;
  try { bin = atob(padded); } catch { throw new Error('This is not valid Base64. Check that nothing was cut off.'); }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const encodeBase64 = (text, opts) => bytesToBase64(new TextEncoder().encode(String(text)), opts);

/** Decodes to text. Throws if the bytes are not valid UTF-8 text (they are probably a file). */
export function decodeBase64(text) {
  const bytes = base64ToBytes(text);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch {
    const e = new Error('This decodes to binary data, not text. Use "Decode to file" to save it.');
    e.binary = true;
    throw e;
  }
}

/** Guesses a file type from the first bytes, for naming decoded files. */
export function sniffType(bytes) {
  const b = bytes;
  const sig = (...xs) => xs.every((x, i) => b[i] === x);
  if (sig(0x89, 0x50, 0x4e, 0x47)) return ['image/png', 'png'];
  if (sig(0xff, 0xd8, 0xff)) return ['image/jpeg', 'jpg'];
  if (sig(0x47, 0x49, 0x46)) return ['image/gif', 'gif'];
  if (sig(0x25, 0x50, 0x44, 0x46)) return ['application/pdf', 'pdf'];
  if (sig(0x50, 0x4b, 0x03, 0x04)) return ['application/zip', 'zip'];
  if (sig(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45) return ['image/webp', 'webp'];
  return ['application/octet-stream', 'bin'];
}

/** mode: 'component' (encodeURIComponent, for one value) or 'uri' (encodeURI, keeps :/?#&=). */
export function encodeUrl(text, mode = 'component') {
  return mode === 'uri' ? encodeURI(text) : encodeURIComponent(text);
}

export function decodeUrl(text, { plusAsSpace = true } = {}) {
  const s = plusAsSpace ? String(text).replace(/\+/g, ' ') : String(text);
  try { return decodeURIComponent(s); } catch { throw new Error('This contains a broken %-escape (a % not followed by two hex digits).'); }
}

/** Splits a URL into its parts and query parameters, or returns null if it is not a full URL. */
export function parseUrl(text) {
  let u;
  try { u = new URL(String(text).trim()); } catch { return null; }
  return {
    protocol: u.protocol, host: u.host, pathname: u.pathname, hash: u.hash,
    params: [...u.searchParams.entries()],
  };
}
