import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
vi.mock('../src/lib/google', async (orig) => (await import('./helpers/google')).googleMock(orig as any));
import { choice, deletedAuth, harness, member, today, yesterday } from './helpers/app';
import { app } from './helpers/routes';
import { addDays } from '../src/lib/util';
import { guestMayCall, ipBucket, purgeInactiveGuests } from '../src/lib/guest';
import { purgeOldRecords } from '../src/lib/events';
import { fsOf } from '../src/lib/domain';

let h: ReturnType<typeof harness>;
const G = { as: 'anon:g1', country: 'TR' };
const say = (o: Record<string, unknown> = {}, who: Record<string, unknown> = G) => h.call('POST', '/v1/answers', { ...who, body: { questionId: today, optionId: 'a', ageConfirmed: true, lang: 'en', ...o } } as any);
beforeEach(() => { h = harness(app); deletedAuth.length = 0; h.db.put(`questions/${today}`, choice()); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('guest answers', () => {
  it('creates the guest and an unpublished answer that counts in the statistics', async () => {
    const r = await say();
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ answer: { status: 'guest', nickname: null, country: 'TR', countrySource: 'ip', lang: 'en' }, stats: { total: 1, byCountry: { TR: { total: 1 } } }, streak: { streak: 1 } });
    const u = h.db.get('users/g1')!;
    expect(u).toMatchObject({ guest: true, lang: 'en', country: 'TR', countrySource: 'ip', streak: 1, freezes: 0, suggestCredits: 0, totalAnswers: 1, lastAnswerDate: today });
    expect(u.nickname).toBeUndefined();
    expect(u.createdAt).toBeTruthy();
    const me = await h.call('GET', '/v1/me', { as: 'anon:g1' });
    expect(me.json).toMatchObject({ guest: true, answeredToday: true, profileComplete: false, user: { guest: true } });
  });
  it('rules: age, comment, text question, second answer, banned, unknown country', async () => {
    expect((await say({ ageConfirmed: undefined })).code).toBe('AGE_CONFIRM_REQUIRED');
    expect(await say({ comment: 'hello' })).toMatchObject({ status: 403, code: 'PROFILE_REQUIRED' });
    expect((await say({}, { as: 'anon:g1' })).code).toBe('LOCATION_REQUIRED');
    await say();
    expect((await say()).code).toBe('ALREADY_ANSWERED');
    h.db.put('users/g2', { guest: true, banned: true, country: 'TR' });
    expect((await say({}, { as: 'anon:g2' })).code).toBe('BANNED');
    h.db.put(`questions/${today}`, choice({ type: 'text', options: null }));
    expect((await say({ optionId: undefined, comment: 'x' }, { as: 'anon:g3', country: 'TR' })).code).toBe('PROFILE_REQUIRED');
    expect((await say({}, { as: 'member-without-profile', country: 'TR' })).code).toBe('PROFILE_REQUIRED');
  });
  it('next day: streak goes on', async () => {
    h.db.put('users/g1', { guest: true, guestAt: new Date(), country: 'TR', countrySource: 'manual', streak: 3, bestStreak: 3, lastAnswerDate: yesterday, freezes: 0, totalAnswers: 3, createdAt: new Date() });
    expect((await say()).json).toMatchObject({ streak: { streak: 4 }, stats: { byCountry: {} } });
    expect(h.db.get('users/g1')!.totalAnswers).toBe(4);
  });
  it('50 guest answers per network and day, also under parallel requests; members are not affected', async () => {
    const r: any[] = [];
    for (let i = 0; i < 49; i++) r.push(await say({}, { as: `anon:x${i}`, country: 'TR' }));
    expect(r.every((x) => x.status === 200)).toBe(true);
    const p = await Promise.all(['p1', 'p2', 'p3'].map((x) => say({}, { as: `anon:${x}`, country: 'TR' })));
    expect(p.filter((x) => x.status === 200)).toHaveLength(1);
    expect(p.filter((x) => x.code === 'GUEST_LIMIT')).toHaveLength(2);
    expect((await say({}, { as: 'anon:other', country: 'TR', ip: '5.6.7.8' })).status).toBe(200);
    h.db.put('users/elif', member());
    expect((await say({}, { as: 'elif' })).status).toBe(200);
    expect(h.db.paths('guestIps/')).toHaveLength(2);
    expect(JSON.stringify(h.db.paths('guestIps/').map((x) => [x, h.db.get(x)]))).not.toContain('1.2.3.4');
  });
  it('IPv6 customers count per /64', () => {
    expect(ipBucket('2a02:e0:1:2:aaaa::1')).toBe(ipBucket('2A02:00e0:1:2:bbbb:0:0:9'));
    expect(ipBucket('2a02::1')).toBe('2a02:0:0:0');
    expect(ipBucket('::ffff:1.2.3.4')).toBe('1.2.3.4');
  });
  it('an anonymous token that outlived the upgrade answers as the member', async () => {
    h.db.put('users/g1', member());
    expect((await say({ ageConfirmed: undefined })).json.answer).toMatchObject({ status: 'visible', nickname: 'Elif' });
  });
});

describe('what guests may call', () => {
  it('403 PROFILE_REQUIRED for everything social', async () => {
    for (const [m, p] of [['POST', '/v1/likes'], ['POST', '/v1/reports'], ['POST', '/v1/blocks'], ['DELETE', '/v1/blocks/x'], ['POST', '/v1/suggestions'], ['POST', '/v1/location'],
      ['POST', '/v1/profile'], ['POST', '/v1/guest/merge'], ['POST', '/v1/translate'], ['GET', `/v1/answers?questionId=${yesterday}`]])
      expect(await h.call(m, p, { as: 'anon:g1', ...(m === 'POST' ? { body: {} } : {}) }), p).toMatchObject({ status: 403, code: 'PROFILE_REQUIRED' });
    expect((await h.call('GET', '/admin/metrics', { as: 'anon:g1' })).status).toBe(403);
  });
  it('allowed: me, stats, discover, compare, friend, push, account, manual country', async () => {
    for (const p of ['/v1/me', '/v1/stats', '/v1/discover', '/v1/compare', '/v1/compare/popular', '/v1/push/register', '/v1/account', '/v1/location/manual', '/v1/friend/links']) expect(guestMayCall('GET', p), p).toBe(true);
    await say();
    expect((await h.call('GET', `/v1/discover?questionId=${today}`, G)).status).toBe(200);
    expect((await h.call('POST', '/v1/push/register', { ...G, body: { token: 'ExponentPushToken[x]', platform: 'ios', lang: 'tr', tz: 'Europe/Istanbul' } })).status).toBe(200);
    expect((await h.call('POST', '/v1/friend/links', { ...G, body: { questionId: today } })).status).toBe(200);
  });
  it('manual country: works before the first answer, no KV write, today\'s statistics stay', async () => {
    expect((await h.call('POST', '/v1/location/manual', { ...G, body: { country: 'fr' } })).json).toMatchObject({ country: 'FR' });
    expect(h.kv.puts).toBe(0);
    expect(h.db.get('users/g1')).toMatchObject({ guest: true, country: 'FR', totalAnswers: 0 });
    expect((await say()).json.answer).toMatchObject({ country: 'FR', countrySource: 'manual' });
    await h.call('POST', '/v1/location/manual', { ...G, body: { country: 'IT' } });
    expect(h.db.get(`answers/${today}_g1`)!.country).toBe('FR');
  });
  it('guest answers never show up in lists', async () => {
    await say();
    h.db.put('users/elif', member());
    await say({}, { as: 'elif' });
    const l = await h.call('GET', `/v1/answers?questionId=${today}`, { as: 'elif' });
    expect(l.json.answers.map((a: any) => a.uid)).toEqual(['elif']);
  });
});

describe('upgrade: first profile of a linked guest', () => {
  it('drops the guest markers and leaves old answers unpublished', async () => {
    await say();
    const created = '2026-01-01T00:00:00.000Z';
    h.db.put('users/g1', { ...h.db.get('users/g1'), createdAt: new Date(created), guestAt: new Date(created), guestActiveAt: new Date(created) });
    expect((await h.call('GET', '/v1/me', { as: 'g1' })).json.guest).toBeUndefined();
    const r = await h.call('POST', '/v1/profile', { as: 'g1', body: { nickname: 'Deniz', lang: 'tr', ageConfirmed: true } });
    expect(r.status).toBe(200);
    const u = h.db.get('users/g1')!;
    expect(u).toMatchObject({ nickname: 'Deniz', streak: 1, totalAnswers: 1, country: 'TR' });
    for (const k of ['guest', 'guestAt', 'guestActiveAt']) expect(u).not.toHaveProperty(k);
    expect(u.createdAt > created).toBe(true);
    expect(h.db.get(`answers/${today}_g1`)).toMatchObject({ status: 'guest', nickname: null });
  });
  it('a banned e-mail cannot come back through a guest account', async () => {
    const { banKey } = await import('../src/lib/domain');
    const g = await import('../src/lib/google');
    vi.spyOn(g, 'verifyIdToken').mockResolvedValue({ uid: 'g1', email: 'bad@x.com' });
    h.db.put('users/g1', { guest: true, createdAt: new Date() });
    h.db.put((await banKey('bad@x.com'))!, {});
    expect((await h.call('POST', '/v1/profile', { as: 'g1', body: { nickname: 'Deniz', lang: 'tr', ageConfirmed: true } })).code).toBe('BANNED');
  });
});

describe('POST /v1/guest/merge', () => {
  const merge = (as = 'elif', guestToken = 'anon:g1') => h.call('POST', '/v1/guest/merge', { as, body: { guestToken } });
  const past = addDays(today, -3);
  const seed = async (who = member({ streak: 2, bestStreak: 2, lastAnswerDate: yesterday, totalAnswers: 2 })) => {
    await say();
    const a = h.db.get(`answers/${today}_g1`)!;
    for (const d of [yesterday, past]) { h.db.put(`answers/${d}_g1`, { ...a, questionId: d, createdAt: new Date(`${d}T10:00:00Z`) }); h.db.put(`statsRaw/${d}`, { total: 2, byOption: { a: 2 }, byCountry: { TR: { total: 2, a: 2 } }, byCity: {}, byGender: {}, byAge: {} }); }
    h.db.put(`answers/${yesterday}_elif`, { ...a, uid: 'elif', questionId: yesterday });
    h.db.put('users/elif', who);
    h.db.put('friendLinks/ABCDEFGHJK', { ownerUid: 'g1', questionId: today, createdAt: new Date() });
    h.db.put('pushTokens/g1', { token: 't' });
  };
  it('moves free days, drops taken ones, corrects the counters, deletes the guest', async () => {
    await seed();
    expect((await merge()).json).toEqual({ moved: 2, dropped: 1 });
    expect(h.db.get(`answers/${today}_elif`)).toMatchObject({ uid: 'elif', status: 'guest', nickname: null, city: 'Ankara', gender: 'female', ageGroup: '25-34', countrySource: 'gps' });
    expect(h.db.get(`answers/${past}_elif`)!.createdAt).toBe(`${past}T10:00:00.000Z`);
    expect(h.db.get('users/elif')).toMatchObject({ streak: 3, bestStreak: 3, lastAnswerDate: today, totalAnswers: 4 });
    expect(h.db.get(`statsRaw/${today}`)).toMatchObject({ total: 1, byCountry: { TR: { total: 1, a: 1 } }, byCity: { 'TR|Ankara': { total: 1, a: 1 } }, byGender: { female: { total: 1 } } });
    expect(h.db.get(`stats/${yesterday}`)).toMatchObject({ total: 1, byOption: { a: 1 } });
    expect(h.db.get(`stats/${past}`)!.total).toBe(2);
    expect(h.db.get('friendLinks/ABCDEFGHJK')!.ownerUid).toBe('elif');
    for (const p of ['users/g1', 'pushTokens/g1', `answers/${today}_g1`]) expect(h.db.get(p)).toBeUndefined();
    expect(deletedAuth).toEqual(['g1']);
    expect((await merge()).json).toEqual({ moved: 0, dropped: 0 }); // idempotent
    expect(h.db.get('users/elif')!.totalAnswers).toBe(4);
  });
  it('two merges at the same time count everything once', async () => {
    await seed();
    const r = await Promise.all([merge(), merge()]);
    expect(r.map((x) => x.status)).toContain(200);
    expect(h.db.get('users/elif')!.totalAnswers).toBe(4);
    expect(h.db.get(`statsRaw/${today}`)!.total).toBe(1);
    expect(h.db.get(`statsRaw/${yesterday}`)!.total).toBe(1);
  });
  it('refuses wrong tokens and accounts', async () => {
    await say();
    expect(await merge('newbie')).toMatchObject({ status: 409, code: 'PROFILE_REQUIRED' });
    h.db.put('users/elif', member());
    expect(await merge('elif', 'other')).toMatchObject({ status: 400, code: 'INVALID_GUESTTOKEN' });
    expect(await merge('elif', 'anon:elif')).toMatchObject({ status: 400 });
    expect(await merge('elif', 'expired')).toMatchObject({ status: 400, code: 'INVALID_GUESTTOKEN' }); // not 401
    h.db.put('users/real', member({ nickname: 'Real' }));
    expect(await merge('elif', 'anon:real')).toMatchObject({ status: 409, code: 'NOT_A_GUEST' });
    h.db.put('users/elif', member({ banned: true }));
    expect((await merge()).code).toBe('BANNED');
    expect(h.db.get(`answers/${today}_g1`)).toBeTruthy();
  });
  it('a banned guest brings nothing along', async () => {
    await seed();
    h.db.put('users/g1', { ...h.db.get('users/g1'), banned: true });
    expect((await merge()).json).toEqual({ moved: 0, dropped: 3 });
    expect(h.db.paths('friendLinks/')).toEqual([]);
  });
  it('more answers than fit in one commit', async () => {
    h.db.put('users/elif', member()); h.db.put('users/g1', { guest: true });
    for (let i = 1; i <= 100; i++) { const d = addDays(today, -i); h.db.put(`answers/${d}_g1`, { questionId: d, uid: 'g1', optionId: 'a', country: 'TR', status: 'guest', nickname: null }); h.db.put(`stats/${d}`, { total: 1, byOption: { a: 1 }, byCountry: { TR: { total: 1, a: 1 } } }); }
    expect((await merge()).json).toEqual({ moved: 100, dropped: 0 });
    expect(h.db.get('users/elif')!.totalAnswers).toBe(100);
  });
});

describe('clean-up', () => {
  it('guest IP counters: yesterday stays, older go; error groups after 90 days', async () => {
    const at = new Date();
    for (const d of [today, yesterday, addDays(today, -2), addDays(today, -5)]) h.db.put(`guestIps/${d}_x`, { count: 1 });
    h.db.put('clientErrors/new', { lastAt: new Date(at.getTime() - 89 * 86400_000) }); h.db.put('clientErrors/old', { lastAt: new Date(at.getTime() - 91 * 86400_000) });
    await purgeOldRecords(fsOf(h.env), at);
    expect(h.db.paths('guestIps/')).toEqual([`guestIps/${yesterday}_x`, `guestIps/${today}_x`]);
    expect(h.db.paths('clientErrors/')).toEqual(['clientErrors/new']);
  });
  it('guests inactive for 12 months are removed; one who still opens the app is kept and does not block the queue', async () => {
    const at = new Date(), ago = (d: number) => new Date(at.getTime() - d * 86400_000);
    h.db.put('users/opens', { guest: true, guestAt: ago(500), guestActiveAt: ago(500) }); h.db.put('pushTokens/opens', { lastSeenAt: ago(5), updatedAt: ago(500) });
    h.db.put('users/gone', { guest: true, guestAt: ago(400), guestActiveAt: ago(400) });
    h.db.put('users/fresh', { guest: true, guestAt: ago(400), guestActiveAt: ago(300) });
    h.db.put('users/elif', member());
    const removed: string[] = [];
    const run = () => purgeInactiveGuests(fsOf(h.env), at, async (u) => { removed.push(u); h.db.rows.delete(`users/${u}`); }, 1);
    await run(); await run(); await run();
    expect(removed).toEqual(['gone']);
    expect(h.db.paths('users/')).toEqual(['users/elif', 'users/fresh', 'users/opens']);
  });
});
