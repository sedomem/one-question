// Sign in with Apple token revocation on account deletion (App Store guideline 5.1.1(v)).
import type { Env } from '../env';
import { bytesToB64url, pemToDer, strToB64url } from './crypto';

const APPLE = 'https://appleid.apple.com';

/** ES256 client_secret JWT for Apple's /auth/token and /auth/revoke (valid 5 min). */
export async function appleClientSecret(
  o: { teamId: string; keyId: string; clientId: string; privateKey: string },
  now = Math.floor(Date.now() / 1000),
): Promise<string> {
  const header = strToB64url(JSON.stringify({ alg: 'ES256', kid: o.keyId, typ: 'JWT' }));
  const claims = strToB64url(JSON.stringify({ iss: o.teamId, iat: now, exp: now + 300, aud: APPLE, sub: o.clientId }));
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(o.privateKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  // WebCrypto ECDSA signatures are already raw r||s (JWS format), no DER conversion needed.
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${header}.${claims}`));
  return `${header}.${claims}.${bytesToB64url(sig)}`;
}

/**
 * Exchange a fresh authorization code for a token and revoke it. Best-effort: never throws,
 * logs failures without secrets/tokens. Returns true when Apple accepted the revoke.
 */
export async function revokeAppleToken(env: Env, code: string): Promise<boolean> {
  const { APPLE_TEAM_ID: teamId, APPLE_KEY_ID: keyId, APPLE_CLIENT_ID: clientId, APPLE_PRIVATE_KEY: privateKey } = env;
  if (!teamId || !keyId || !clientId || !privateKey) {
    console.log('apple revoke skipped: APPLE_* config missing');
    return false;
  }
  try {
    const secret = await appleClientSecret({ teamId, keyId, clientId, privateKey });
    const form = { 'content-type': 'application/x-www-form-urlencoded' };
    const tr = await fetch(`${APPLE}/auth/token`, {
      method: 'POST',
      headers: form,
      body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: clientId, client_secret: secret }),
    });
    if (!tr.ok) {
      console.error('apple token exchange failed', tr.status, (await tr.text()).slice(0, 200));
      return false;
    }
    const t = (await tr.json()) as { refresh_token?: string; access_token?: string };
    const [token, hint] = t.refresh_token ? [t.refresh_token, 'refresh_token'] : [t.access_token, 'access_token'];
    if (!token) {
      console.error('apple token exchange returned no token');
      return false;
    }
    const rr = await fetch(`${APPLE}/auth/revoke`, {
      method: 'POST',
      headers: form,
      body: new URLSearchParams({ client_id: clientId, client_secret: secret, token, token_type_hint: hint }),
    });
    if (!rr.ok) {
      console.error('apple revoke failed', rr.status, (await rr.text()).slice(0, 200));
      return false;
    }
    return true;
  } catch (e) {
    console.error('apple revoke error', e instanceof Error ? e.message : 'unknown');
    return false;
  }
}
