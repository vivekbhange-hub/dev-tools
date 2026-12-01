// JWT decoding and (optional) signature checking with WebCrypto. Works in browsers and Node 20+.
import { base64ToBytes } from './encoding.js';

const td = new TextDecoder();
const te = new TextEncoder();

export function decodeJwt(token) {
  const t = String(token).trim().replace(/^Bearer\s+/i, '');
  const parts = t.split('.');
  if (parts.length !== 3) throw new Error(`A JWT has three parts separated by dots. This has ${parts.length}.`);
  const part = (p, name) => {
    try { return JSON.parse(td.decode(base64ToBytes(p))); } catch { throw new Error(`The ${name} is not valid Base64url-encoded JSON.`); }
  };
  const header = part(parts[0], 'header');
  const payload = part(parts[1], 'payload');
  return { header, payload, signature: parts[2], signingInput: `${parts[0]}.${parts[1]}` };
}

/** Human-readable times and status for exp, nbf and iat. now is in seconds. */
export function claimTimes(payload, now = Math.floor(Date.now() / 1000)) {
  const out = {};
  for (const k of ['iat', 'nbf', 'exp']) {
    if (typeof payload?.[k] === 'number') out[k] = new Date(payload[k] * 1000).toISOString();
  }
  let status = 'No expiry (exp) claim.';
  if (typeof payload?.exp === 'number') status = payload.exp < now ? 'Expired.' : 'Not expired yet.';
  if (typeof payload?.nbf === 'number' && payload.nbf > now) status = 'Not valid yet (nbf is in the future).';
  return { times: out, status };
}

const HASH = { 256: 'SHA-256', 384: 'SHA-384', 512: 'SHA-512' };

function pemToDer(pem) {
  const b64 = String(pem).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  return base64ToBytes(b64);
}

/**
 * Checks the signature. key: the shared secret for HS*, or a PEM public key (SPKI) for RS*, PS* and ES*.
 * Returns true or false; throws for unsupported algorithms or unreadable keys.
 */
export async function verifyJwt(token, key, { secretIsBase64 = false } = {}) {
  const { header, signingInput, signature } = decodeJwt(token);
  const alg = String(header.alg || '');
  const m = alg.match(/^(HS|RS|PS|ES)(256|384|512)$/);
  if (!m) throw new Error(alg === 'none' ? 'This token is unsigned (alg "none"), so there is nothing to check.' : `Checking ${alg} signatures is not supported.`);
  const [, fam, bits] = m;
  const hash = HASH[bits];
  const subtle = globalThis.crypto.subtle;
  const data = te.encode(signingInput);
  const sig = base64ToBytes(signature);
  if (fam === 'HS') {
    const raw = secretIsBase64 ? base64ToBytes(key) : te.encode(key);
    const k = await subtle.importKey('raw', raw, { name: 'HMAC', hash }, false, ['verify']);
    return subtle.verify('HMAC', k, sig, data);
  }
  let k;
  try {
    if (fam === 'RS') k = await subtle.importKey('spki', pemToDer(key), { name: 'RSASSA-PKCS1-v1_5', hash }, false, ['verify']);
    if (fam === 'PS') k = await subtle.importKey('spki', pemToDer(key), { name: 'RSA-PSS', hash }, false, ['verify']);
    if (fam === 'ES') k = await subtle.importKey('spki', pemToDer(key), { name: 'ECDSA', namedCurve: { 256: 'P-256', 384: 'P-384', 512: 'P-521' }[bits] }, false, ['verify']);
  } catch {
    throw new Error('The public key could not be read. Paste it in PEM format, starting with -----BEGIN PUBLIC KEY-----.');
  }
  if (fam === 'RS') return subtle.verify('RSASSA-PKCS1-v1_5', k, sig, data);
  if (fam === 'PS') return subtle.verify({ name: 'RSA-PSS', saltLength: Number(bits) / 8 }, k, sig, data);
  return subtle.verify({ name: 'ECDSA', hash }, k, sig, data);
}
