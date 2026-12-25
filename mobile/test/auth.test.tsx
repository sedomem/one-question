import { act, createElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mount } from './render';

const h = vi.hoisted(() => {
  const s = {
    listener: null as null | ((u: any) => void),
    auth: { currentUser: null as any },
    storage: {} as Record<string, string>,
    api: null as any,
    link: null as any,
    signIn: null as any,
    anon: null as any,
    apple: null as any,
    set(u: any) {
      const changed = u?.uid !== s.auth.currentUser?.uid;
      s.auth.currentUser = u;
      if (changed) s.listener?.(u);
    },
  };
  return s;
});

vi.mock('@/lib/firebase', () => ({ auth: h.auth, db: {} }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'x', digestStringAsync: async () => 'h', CryptoDigestAlgorithm: {} }));
vi.mock('expo-apple-authentication', () => ({ signInAsync: (...a: any[]) => h.apple(...a), AppleAuthenticationScope: {} }));
vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure() {}, hasPlayServices: async () => true, signIn: async () => ({ data: { idToken: 'g' } }), signOut: async () => {} },
  isErrorWithCode: () => false,
  isSuccessResponse: () => true,
  statusCodes: {},
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    multiGet: async (ks: string[]) => ks.map((k) => [k, h.storage[k] ?? null]),
    setItem: async (k: string, v: string) => void (h.storage[k] = v),
    removeItem: async (k: string) => void delete h.storage[k],
  },
}));
vi.mock('@/lib/config', () => ({ GOOGLE_WEB_CLIENT_ID: '', GOOGLE_IOS_CLIENT_ID: '' }));
vi.mock('@/i18n', () => ({ useI18n: () => ({ lang: 'tr', setLang }) }));
const setLang = vi.hoisted(() => () => {});
vi.mock('@/lib/api', () => ({
  api: (...a: any[]) => h.api(...a),
  ApiError: class extends Error {
    constructor(public status: number, public code: string) {
      super(code);
    }
  },
}));
vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: { credential: () => ({ id: 'google' }) },
  OAuthProvider: Object.assign(class { credential = () => ({ id: 'apple' }); }, { credentialFromError: () => null }),
  onAuthStateChanged: (_: unknown, cb: any) => {
    h.listener = cb;
    queueMicrotask(() => cb(h.auth.currentUser));
    return () => {};
  },
  linkWithCredential: (...a: any[]) => h.link(...a),
  signInWithCredential: (...a: any[]) => h.signIn(...a),
  signInAnonymously: (...a: any[]) => h.anon(...a),
  signOut: async () => h.set(null),
}));

const { ApiError } = await import('@/lib/api');
const { AuthProvider, useAuth } = await import('@/auth/AuthProvider');

const user = (uid: string, isAnonymous: boolean) => {
  const u = { uid, isAnonymous, getIdToken: async () => `token-${uid}`, getIdTokenResult: async () => ({ signInProvider: u.isAnonymous ? 'anonymous' : 'google.com' }) };
  return u;
};
let ctx: ReturnType<typeof useAuth>;
const Probe = () => ((ctx = useAuth()), null);
const start = async (u: any, storage: Record<string, string> = {}) => {
  h.auth.currentUser = u;
  h.storage = storage;
  await mount(createElement(AuthProvider, null, createElement(Probe)));
};
const calls = () => h.api.mock.calls.map(([path, o]: any[]) => `${o?.method ?? 'GET'} ${path}`);
const member = { uid: 'm', nickname: 'ayse', lang: 'tr', answeredToday: false };
const taken = () => Promise.reject(Object.assign(new Error(), { code: 'auth/credential-already-in-use' }));

beforeEach(() => {
  h.api = vi.fn(async (p: string) => (p === '/v1/me' ? (h.auth.currentUser?.isAnonymous ? { user: null, answeredToday: false } : member) : {}));
  h.anon = vi.fn(async () => h.set(user('g', true)));
  h.link = vi.fn(async (u: any) => void (u.isAnonymous = false));
  h.signIn = vi.fn(async () => h.set(user('m', false)));
  h.apple = vi.fn(async () => ({ identityToken: 'a' }));
});

describe('guest session', () => {
  it('two taps open one session, and it needs no loading screen', async () => {
    await start(null, { 'oq:guest': '1' });
    expect(ctx.ready && ctx.guest).toBe(true);
    await act(async () => void (await Promise.all([ctx.ensureGuest(), ctx.ensureGuest()])));
    expect(h.anon).toHaveBeenCalledTimes(1);
    expect(ctx).toMatchObject({ isAnonymous: true, isMember: false, meStatus: 'ready', guest: true });
    expect(calls()).toEqual([]);
  });
  it('reports a disabled provider or no network, and works on the next try', async () => {
    await start(null, { 'oq:guest': '1' });
    h.anon.mockRejectedValueOnce(new Error('auth/operation-not-allowed'));
    await act(async () => expect(await ctx.ensureGuest()).toBe(false));
    await act(async () => expect(await ctx.ensureGuest()).toBe(true));
    expect(ctx.me?.guest).toBe(true);
  });
  it('a slow session never replaces the account signed in to meanwhile', async () => {
    await start(null, { 'oq:guest': '1' });
    let arrive = () => {};
    h.anon = vi.fn(() => new Promise<void>((r) => (arrive = () => (h.set(user('g', true)), r()))));
    h.link = vi.fn(taken);
    await act(async () => {
      ctx.ensureGuest();
      const done = ctx.signInGoogle();
      await new Promise((r) => setTimeout(r, 5));
      arrive();
      await done;
    });
    expect(h.auth.currentUser.uid).toBe('m');
    expect(ctx.isMember).toBe(true);
  });
});

describe('guest signs in', () => {
  it('new account: same uid, profile form next, and a member after a restart without a profile', async () => {
    await start(user('g', true), { 'oq:guest': '1' });
    await act(async () => void (await ctx.signInGoogle()));
    expect(ctx).toMatchObject({ isAnonymous: false, meStatus: 'missing', guest: false, isMember: false });
    h.api = vi.fn(async () => ({ uid: 'g', profileComplete: false }));
    await start(user('g', false));
    expect(ctx.meStatus).toBe('missing');
  });
  it('existing account: merges before loading the profile', async () => {
    await start(user('g', true), { 'oq:guest': '1' });
    h.link = vi.fn(taken);
    h.api.mockClear();
    await act(async () => void (await ctx.signInGoogle()));
    expect(calls()).toEqual(['DELETE /v1/push/register', 'POST /v1/guest/merge', 'GET /v1/me']);
    expect(h.api.mock.calls[1][1].body).toEqual({ guestToken: 'token-g' });
    expect(ctx.isMember).toBe(true);
  });
  it('merge waits for a missing profile, then runs once', async () => {
    await start(user('g', true));
    h.link = vi.fn(taken);
    let profile = false;
    h.api = vi.fn(async (p: string) => {
      if (p === '/v1/guest/merge' && !profile) throw new ApiError(409, 'PROFILE_REQUIRED', '');
      return p === '/v1/me' ? (profile ? member : { uid: 'm' }) : {};
    });
    await act(async () => void (await ctx.signInGoogle()));
    expect(ctx.meStatus).toBe('missing');
    profile = true;
    await act(async () => void (await ctx.refreshMe()));
    await act(async () => void (await ctx.refreshMe()));
    expect(ctx.isMember).toBe(true);
    expect(calls().filter((c: string) => c.endsWith('merge'))).toHaveLength(2);
  });
  it('Apple token used up and the second window closed: still the same guest, nothing merged', async () => {
    await start(user('g', true));
    h.link = vi.fn(taken);
    h.signIn = vi.fn(() => Promise.reject(Object.assign(new Error(), { code: 'auth/missing-or-invalid-nonce' })));
    h.apple.mockResolvedValueOnce({ identityToken: 'a' }).mockRejectedValueOnce(Object.assign(new Error(), { code: 'ERR_REQUEST_CANCELED' }));
    await act(async () => expect(await ctx.signInApple()).toBe(false));
    expect(ctx).toMatchObject({ isAnonymous: true, meStatus: 'ready' });
    expect(calls()).not.toContain('POST /v1/guest/merge');
  });
  it('a failed /me of the old guest does not disturb the profile form', async () => {
    await start(user('g', true));
    let fail = () => {};
    h.api = vi.fn(() => new Promise((_, r) => (fail = () => r(new ApiError(0, 'NETWORK', '')))));
    await act(async () => {
      const old = ctx.refreshMe();
      await ctx.signInGoogle();
      fail();
      await old;
    });
    expect(ctx.meStatus).toBe('missing');
  });
});

describe('update from 2.2.0 and leaving', () => {
  it('a member stays signed in, an offline start can be retried', async () => {
    h.api = vi.fn(() => Promise.reject(new ApiError(0, 'NETWORK', '')));
    await start(user('m', false), { 'oq:onboarded': '1' });
    expect(ctx.meStatus).toBe('error');
    h.api = vi.fn(async () => member);
    await act(async () => void (await ctx.refreshMe()));
    expect(ctx.isMember).toBe(true);
  });
  it('a signed-out guest keeps browsing and has not accepted 13+ on this version yet', async () => {
    await start(null, { 'oq:onboarded': '1', 'oq:guest': '1' });
    expect(ctx).toMatchObject({ ready: true, user: null, guest: true, ageOk: false });
  });
  it('ending a guest session keeps the app open; a new guest gets a new uid', async () => {
    await start(user('g', true), { 'oq:guest': '1' });
    await act(async () => void (await ctx.signOut()));
    expect(ctx).toMatchObject({ user: null, me: null, guest: true, isAnonymous: false });
    h.anon = vi.fn(async () => h.set(user('g2', true)));
    await act(async () => void (await ctx.ensureGuest()));
    expect(ctx.me).toMatchObject({ uid: 'g2', answeredToday: false, streak: 0 });
  });
});
