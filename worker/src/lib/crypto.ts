// Base64/DER helpers (pure, unit tested).

export function b64ToBytes(s: string): Uint8Array {
  let b = s.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  while (b.length % 4) b += '=';
  const bin = atob(b);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function bytesToB64url(b: Uint8Array | ArrayBuffer): string {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = '';
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const strToB64url = (s: string) => bytesToB64url(new TextEncoder().encode(s));
export const b64urlToStr = (s: string) => new TextDecoder().decode(b64ToBytes(s));

export function pemToDer(pem: string): Uint8Array {
  return b64ToBytes(pem.replace(/-----(BEGIN|END)[^-]+-----/g, '').replace(/\\n/g, '').replace(/\s+/g, ''));
}

/** ECDSA DER signature (SEQUENCE{INTEGER r, INTEGER s}) → raw r||s (size bytes each). */
export function derToRawEcdsa(der: Uint8Array, size = 32): Uint8Array {
  let i = 0;
  if (der[i++] !== 0x30) throw new Error('DER: expected SEQUENCE');
  let len = der[i++];
  if (len & 0x80) { const n = len & 0x7f; len = 0; for (let k = 0; k < n; k++) len = (len << 8) | der[i++]; }
  if (i + len !== der.length) throw new Error('DER: bad length');
  const readInt = (): Uint8Array => {
    if (der[i++] !== 0x02) throw new Error('DER: expected INTEGER');
    const l = der[i++];
    if (l & 0x80 || l === 0) throw new Error('DER: bad INTEGER length');
    let v = der.slice(i, i + l);
    i += l;
    while (v.length > 1 && v[0] === 0) v = v.slice(1);
    if (v.length > size) throw new Error('DER: INTEGER too long');
    const out = new Uint8Array(size);
    out.set(v, size - v.length);
    return out;
  };
  const r = readInt(), s = readInt();
  if (i !== der.length) throw new Error('DER: trailing bytes');
  const raw = new Uint8Array(size * 2);
  raw.set(r, 0);
  raw.set(s, size);
  return raw;
}

/** AdMob SSV: signed message is the query string up to (not incl.) "&signature=". */
export function parseSsvQuery(query: string): { message: string; signature: string; keyId: string; params: URLSearchParams } {
  const q = query.startsWith('?') ? query.slice(1) : query;
  const idx = q.indexOf('&signature=');
  if (idx < 0) throw new Error('missing signature');
  const message = q.slice(0, idx);
  // Only the signed portion is trusted for params; signature/key_id come from the tail.
  const params = new URLSearchParams(message);
  const tail = new URLSearchParams(q.slice(idx + 1));
  const signature = tail.get('signature');
  const keyId = tail.get('key_id');
  if (!signature || !keyId) throw new Error('missing signature or key_id');
  return { message, signature, keyId, params };
}
