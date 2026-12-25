import { describe, it, expect, beforeAll, vi } from 'vitest';
import { verifyIdToken } from '../src/lib/google';
import { bytesToB64url, strToB64url } from '../src/lib/crypto';
import type { Env } from '../src/env';

let key: CryptoKey;
let env: Env;
beforeAll(async () => {
  const kp = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  key = kp.privateKey;
  const jwk = { ...((await crypto.subtle.exportKey('jwk', kp.publicKey)) as JsonWebKey), kid: 'k1' };
  env = { FIREBASE_PROJECT_ID: 'p', OQ_KV: { get: async () => ({ keys: [jwk], exp: Date.now() + 1e6 }), put: vi.fn() } } as any;
});
const token = async (firebase: unknown) => {
  const t = Math.floor(Date.now() / 1000);
  const m = `${strToB64url(JSON.stringify({ alg: 'RS256', kid: 'k1' }))}.${strToB64url(JSON.stringify({ aud: 'p', iss: 'https://securetoken.google.com/p', sub: 'u1', iat: t, exp: t + 3600, firebase }))}`;
  return `${m}.${bytesToB64url((await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(m))) as ArrayBuffer)}`;
};
describe('verifyIdToken: guest sessions', () => {
  it('anonymous provider → anonymous', async () => expect(await verifyIdToken(env, await token({ sign_in_provider: 'anonymous', identities: {} }))).toMatchObject({ uid: 'u1', anonymous: true }));
  it('Google session → no flag', async () => expect((await verifyIdToken(env, await token({ sign_in_provider: 'google.com', identities: { 'google.com': ['1'] } }))).anonymous).toBeUndefined());
  it('linked account with an old session → member', async () => expect((await verifyIdToken(env, await token({ sign_in_provider: 'anonymous', identities: { 'apple.com': ['1'] } }))).anonymous).toBeUndefined());
});
