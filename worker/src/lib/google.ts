import type { Env, AuthUser } from '../env';
import { ApiError } from './util';
import { b64ToBytes, b64urlToStr, pemToDer, strToB64url, bytesToB64url } from './crypto';

const SCOPES = [
  'https://www.googleapis.com/auth/datastore',
  'https://www.googleapis.com/auth/identitytoolkit',
].join(' ');

interface SA { client_email: string; private_key: string; project_id?: string }
let saCache: SA | null = null;
export function serviceAccount(env: Env): SA {
  if (saCache) return saCache;
  if (!env.FIREBASE_SA_JSON) throw new ApiError(500, 'CONFIG', 'FIREBASE_SA_JSON secret missing');
  saCache = JSON.parse(env.FIREBASE_SA_JSON) as SA;
  return saCache;
}

let memToken: { token: string; exp: number } | null = null;
export async function accessToken(env: Env): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (memToken && memToken.exp - 120 > now) return memToken.token;
  const kv = await env.OQ_KV.get<{ token: string; exp: number }>('gtoken', 'json');
  if (kv && kv.exp - 120 > now) { memToken = kv; return kv.token; }

  const sa = serviceAccount(env);
  const header = strToB64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = strToB64url(JSON.stringify({ iss: sa.client_email, scope: SCOPES, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(sa.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${bytesToB64url(sig)}` }),
  });
  if (!res.ok) {
    console.error('service account token error', res.status, (await res.text()).slice(0, 500));
    throw new ApiError(502, 'GOOGLE_AUTH', 'Upstream auth error');
  }
  const j = (await res.json()) as { access_token: string; expires_in: number };
  memToken = { token: j.access_token, exp: now + j.expires_in };
  await env.OQ_KV.put('gtoken', JSON.stringify(memToken), { expirationTtl: Math.max(60, j.expires_in - 60) });
  return memToken.token;
}

// ---------- Firebase ID token verification ----------
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let jwks: { keys: Record<string, CryptoKey>; exp: number } | null = null;
// Unknown-kid refetches are attacker-triggerable: at most one network fetch per 5 min per isolate.
const REFETCH_MS = 5 * 60_000;
let lastFetch = 0;

async function getKey(env: Env, kid: string): Promise<CryptoKey | undefined> {
  const now = Date.now();
  if (jwks && jwks.exp > now) {
    if (jwks.keys[kid]) return jwks.keys[kid];
    if (now - lastFetch < REFETCH_MS) return undefined;
  }
  let raw: { keys: JsonWebKey[]; exp: number } | null = await env.OQ_KV.get('jwks', 'json');
  const fresh = !!raw && raw.exp > now;
  if (!fresh || !raw!.keys.some((k: any) => k.kid === kid)) {
    if (fresh && now - lastFetch < REFETCH_MS) {
      // unknown kid, recently refetched → use cached keys (kid stays unknown)
    } else {
      lastFetch = now;
      const res = await fetch(JWKS_URL);
      if (!res.ok) throw new ApiError(503, 'JWKS_UNAVAILABLE', 'Could not fetch signing keys');
      const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1] || 3600);
      const next = { keys: ((await res.json()) as { keys: JsonWebKey[] }).keys, exp: now + maxAge * 1000 };
      if (!fresh || JSON.stringify(next.keys) !== JSON.stringify(raw!.keys))
        await env.OQ_KV.put('jwks', JSON.stringify(next), { expirationTtl: Math.max(60, maxAge) });
      raw = next;
    }
  }
  const keys: Record<string, CryptoKey> = {};
  for (const k of raw!.keys as (JsonWebKey & { kid: string })[]) {
    keys[k.kid] = await crypto.subtle.importKey('jwk', { kty: k.kty, n: k.n, e: k.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  }
  jwks = { keys, exp: raw!.exp };
  return keys[kid];
}

export async function verifyIdToken(env: Env, token: string): Promise<AuthUser> {
  const fail = (m: string) => new ApiError(401, 'UNAUTHENTICATED', m);
  const parts = token.split('.');
  if (parts.length !== 3) throw fail('Malformed token');
  let header: any, p: any;
  try { header = JSON.parse(b64urlToStr(parts[0])); p = JSON.parse(b64urlToStr(parts[1])); } catch { throw fail('Malformed token'); }
  if (header.alg !== 'RS256' || !header.kid) throw fail('Bad token header');
  const project = env.FIREBASE_PROJECT_ID;
  const now = Math.floor(Date.now() / 1000);
  if (p.aud !== project || p.iss !== `https://securetoken.google.com/${project}`) throw fail('Bad audience/issuer');
  if (typeof p.sub !== 'string' || !p.sub || p.sub.length > 128) throw fail('Bad subject');
  if (typeof p.exp !== 'number' || p.exp < now - 5) throw fail('Token expired');
  if (typeof p.iat !== 'number' || p.iat > now + 300) throw fail('Token issued in the future');
  if (p.auth_time && p.auth_time > now + 300) throw fail('Bad auth_time');
  const key = await getKey(env, header.kid);
  if (!key) throw fail('Unknown signing key');
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64ToBytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) throw fail('Bad signature');
  // A linked account counts as a member even if its session still reports the original provider.
  const anonymous = p.firebase?.sign_in_provider === 'anonymous' && !Object.keys(p.firebase.identities ?? {}).length;
  return { uid: p.sub, email: p.email, emailVerified: !!p.email_verified, ...(anonymous ? { anonymous } : {}) };
}

export async function deleteAuthUser(env: Env, uid: string): Promise<void> {
  const token = await accessToken(env);
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/accounts:delete`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ localId: uid }),
  });
  if (!res.ok && res.status !== 404) {
    const t = await res.text();
    if (!/USER_NOT_FOUND/.test(t)) {
      console.error('auth delete failed', res.status, t.slice(0, 500));
      throw new ApiError(502, 'AUTH_DELETE_FAILED', 'Could not delete auth account');
    }
  }
}
