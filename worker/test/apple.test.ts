import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import { appleClientSecret, revokeAppleToken } from '../src/lib/apple';
import { b64ToBytes, b64urlToStr, bytesToB64url } from '../src/lib/crypto';
import type { Env } from '../src/env';

const fake = vi.hoisted(() => ({ deleteAuthUser: vi.fn(async () => {}) }));
vi.mock('../src/lib/google', async (orig) => ({ ...(await orig<typeof import('../src/lib/google')>()), deleteAuthUser: fake.deleteAuthUser }));
vi.mock('../src/lib/domain', async (orig) => ({
  ...(await orig<typeof import('../src/lib/domain')>()),
  fsOf: () => ({
    get: async () => null,
    queryAll: async () => [],
    del: (p: string) => ({ del: p }),
    set: (p: string) => ({ set: p }),
    transform: (p: string) => ({ transform: p }),
    commit: async () => {},
    commitChunked: async () => {},
  }),
}));
const { deleteAccount } = await import('../src/routes/app');

let pem = '';
let pub: CryptoKey;
beforeAll(async () => {
  const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const der = new Uint8Array((await crypto.subtle.exportKey('pkcs8', kp.privateKey)) as ArrayBuffer);
  const b64 = bytesToB64url(der).replace(/-/g, '+').replace(/_/g, '/');
  pem = `-----BEGIN PRIVATE KEY-----\n${b64.match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----\n`;
  pub = kp.publicKey;
});

const cfg = () => ({ teamId: 'C7B48BF848', keyId: 'ABC123DEFG', clientId: 'com.sedomem.onequestion', privateKey: pem });
const env = (withKey: boolean) =>
  ({ APPLE_TEAM_ID: 'C7B48BF848', APPLE_CLIENT_ID: 'com.sedomem.onequestion', ...(withKey ? { APPLE_KEY_ID: 'ABC123DEFG', APPLE_PRIVATE_KEY: pem } : {}) }) as unknown as Env;

describe('apple client_secret', () => {
  it('ES256 JWT with expected header/claims and a valid signature', async () => {
    const jwt = await appleClientSecret(cfg(), 1_800_000_000);
    const [h, p, s] = jwt.split('.');
    expect(JSON.parse(b64urlToStr(h))).toEqual({ alg: 'ES256', kid: 'ABC123DEFG', typ: 'JWT' });
    expect(JSON.parse(b64urlToStr(p))).toEqual({ iss: 'C7B48BF848', iat: 1_800_000_000, exp: 1_800_000_300, aud: 'https://appleid.apple.com', sub: 'com.sedomem.onequestion' });
    const sig = b64ToBytes(s);
    expect(sig.length).toBe(64); // raw r||s
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, sig, new TextEncoder().encode(`${h}.${p}`))).toBe(true);
  });
  it('accepts PEM with literal \\n escapes', async () => {
    const jwt = await appleClientSecret({ ...cfg(), privateKey: pem.replace(/\n/g, '\\n') }, 1);
    expect(jwt.split('.')).toHaveLength(3);
  });
});

describe('apple revoke', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); fake.deleteAuthUser.mockClear(); });

  it('skips without secrets (no fetch)', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(await revokeAppleToken(env(false), 'code')).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it('exchanges code then revokes refresh_token', async () => {
    const f = vi.fn(async (u: string, _i: RequestInit) =>
      u.endsWith('/auth/token') ? Response.json({ refresh_token: 'rt', access_token: 'at' }) : new Response('', { status: 200 }));
    vi.stubGlobal('fetch', f);
    expect(await revokeAppleToken(env(true), 'the-code')).toBe(true);
    expect(f.mock.calls.map((c) => c[0])).toEqual(['https://appleid.apple.com/auth/token', 'https://appleid.apple.com/auth/revoke']);
    const t = new URLSearchParams(f.mock.calls[0][1].body as URLSearchParams);
    expect(t.get('grant_type')).toBe('authorization_code');
    expect(t.get('code')).toBe('the-code');
    expect(t.get('client_id')).toBe('com.sedomem.onequestion');
    expect(t.get('client_secret')?.split('.')).toHaveLength(3);
    const r = new URLSearchParams(f.mock.calls[1][1].body as URLSearchParams);
    expect(r.get('token')).toBe('rt');
    expect(r.get('token_type_hint')).toBe('refresh_token');
  });

  it('falls back to access_token', async () => {
    const f = vi.fn(async (u: string, _i: RequestInit) => (u.endsWith('/auth/token') ? Response.json({ access_token: 'at' }) : new Response('')));
    vi.stubGlobal('fetch', f);
    expect(await revokeAppleToken(env(true), 'c')).toBe(true);
    const r = new URLSearchParams(f.mock.calls[1][1].body as URLSearchParams);
    expect([r.get('token'), r.get('token_type_hint')]).toEqual(['at', 'access_token']);
  });

  it('never throws on upstream failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"invalid_grant"}', { status: 400 })));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await revokeAppleToken(env(true), 'c')).toBe(false);
    expect(err).toHaveBeenCalled();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('net'); }));
    expect(await revokeAppleToken(env(true), 'c')).toBe(false);
  });
});

describe('deleteAccount + apple', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); fake.deleteAuthUser.mockClear(); });

  it('no code → no Apple calls', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    await deleteAccount(env(true), 'uid1', null);
    expect(f).not.toHaveBeenCalled();
    expect(fake.deleteAuthUser).toHaveBeenCalledOnce();
  });

  it('code but secrets missing → skipped, deletion proceeds', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await deleteAccount(env(false), 'uid1', null, 'code');
    expect(f).not.toHaveBeenCalled();
    expect(fake.deleteAuthUser).toHaveBeenCalledOnce();
  });

  it('code + secrets → token + revoke, then auth delete', async () => {
    const f = vi.fn(async (u: string) => (u.endsWith('/auth/token') ? Response.json({ refresh_token: 'rt' }) : new Response('')));
    vi.stubGlobal('fetch', f);
    await deleteAccount(env(true), 'uid1', null, 'code');
    expect(f.mock.calls.map((c) => c[0])).toEqual(['https://appleid.apple.com/auth/token', 'https://appleid.apple.com/auth/revoke']);
    expect(fake.deleteAuthUser).toHaveBeenCalledOnce();
  });

  it('Apple failure does not block deletion', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 500 })));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await deleteAccount(env(true), 'uid1', null, 'code');
    expect(fake.deleteAuthUser).toHaveBeenCalledOnce();
  });
});
