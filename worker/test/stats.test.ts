import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
vi.mock('../src/lib/google', async (orig) => (await import('./helpers/google')).googleMock(orig as any));
import { choice, harness, member, today, yesterday } from './helpers/app';
import { app } from './helpers/routes';
import { fsOf } from '../src/lib/domain';
import { answerStatsWrite, backfillRaw, ensureRaw, publicStats, publishStats, readRaw, republishRecent } from '../src/lib/stats';
import { addDays } from '../src/lib/util';

let h: ReturnType<typeof harness>;
const answer = (uid: string, day = today, over = {}) => ({ questionId: day, uid, nickname: uid, optionId: 'a', country: 'TR', city: 'Ankara', gender: 'female', ageGroup: '25-34', countrySource: 'gps', status: 'visible', ...over });
const old = (n: number) => ({ total: n, byOption: { a: n }, byCountry: { TR: { total: n, a: n } }, byCity: { 'TR|Ankara': { total: n, a: n } }, byGender: { female: { total: n, a: n } }, byAge: {}, updatedAt: new Date() });
beforeEach(() => { h = harness(app); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const vote = async (uid: string) => { const fs = fsOf(h.env); await fs.commit([fs.create(`answers/${today}_${uid}`, answer(uid)), ...answerStatsWrite(fs, today, answer(uid) as any, 1, 'gps')]); };

describe('raw / published stats', () => {
  it('ensureRaw copies the old counters once, before any increment', async () => {
    h.db.put(`stats/${today}`, old(3));
    const fs = fsOf(h.env);
    await ensureRaw(fs, today);
    await vote('u4');
    expect((await publishStats(fs, today)).get(today)!.total).toBe(4);
    const pub = h.db.get(`stats/${today}`)!;
    expect(pub.total).toBe(4);
    expect(pub.byCountry.TR.total).toBe(4);
    expect(pub.byCity).toEqual({}); // 4 < 5: not in the public copy
    expect(h.db.get(`statsRaw/${today}`)!.byCity['TR|Ankara'].total).toBe(4);
    expect(pub.seed).toBeUndefined();
  });
  it('an increment never starts a raw doc from nothing', async () => {
    const fs = fsOf(h.env);
    await expect(fs.commit(answerStatsWrite(fs, today, answer('x') as any, 1))).rejects.toMatchObject({ status: 404 });
  });
  it('a slow publisher cannot overwrite newer numbers', async () => {
    const fs = fsOf(h.env);
    await ensureRaw(fs, today);
    await vote('u1');
    let once = true;
    h.db.beforeCommit = async (w) => {
      if (!once || !w[0]?.update?.name.includes('/stats/')) return;
      once = false;
      await vote('u2');
      await publishStats(fs, today);
    };
    await publishStats(fs, today);
    expect(h.db.get(`stats/${today}`)!.total).toBe(2);
  });
  it('recounts a day in which the previous Worker version kept counting (before and after the first publish)', async () => {
    const fs = fsOf(h.env);
    const oldWorker = (uid: string) => { h.db.put(`answers/${today}_${uid}`, answer(uid)); h.db.bump(`stats/${today}`, { total: 1, 'byOption.a': 1, 'byCountry.TR.total': 1, 'byCountry.TR.a': 1 }); };
    for (const u of ['o1', 'o2']) oldWorker(u);
    await ensureRaw(fs, today);
    oldWorker('o3'); // after the copy
    await vote('n1');
    await publishStats(fs, today);
    expect(h.db.get(`stats/${today}`)!.total).toBe(4);
    oldWorker('o4'); // after the publish
    await vote('n2');
    await publishStats(fs, today);
    expect(h.db.get(`statsRaw/${today}`)).toMatchObject({ total: 6, byOption: { a: 6 }, byCity: { 'TR|Ankara': { total: 6 } } });
    expect(h.db.get(`stats/${today}`)).toMatchObject({ total: 6, pub: 6 });
  });
  it('one busy day does not hold back the other days', async () => {
    const fs = fsOf(h.env);
    h.db.put(`stats/${today}`, old(1)); h.db.put(`stats/${yesterday}`, old(6));
    await ensureRaw(fs, [today, yesterday]);
    h.db.beforeCommit = (w) => { if (w.some((x: any) => x.update?.name.endsWith(`/stats/${today}`))) h.db.put(`stats/${today}`, old(1)); };
    await publishStats(fs, [today, yesterday]).catch(() => {});
    expect(h.db.get(`stats/${yesterday}`)!.pub).toBe(6);
  });
  it('publishing unchanged numbers writes nothing; days without data are left alone', async () => {
    h.db.put(`stats/${today}`, old(6));
    const fs = fsOf(h.env);
    await republishRecent(fs, new Date(), 3);
    const n = h.db.commits.length;
    await republishRecent(fs, new Date(), 3);
    expect(h.db.commits.length).toBe(n);
    expect(h.db.paths('statsRaw/')).toEqual([`statsRaw/${today}`]);
  });
  it('backfill copies the whole history once', async () => {
    h.db.put('stats/2026-12-01', old(2)); h.db.put('stats/2026-12-02', old(9));
    const fs = fsOf(h.env);
    await backfillRaw(h.env, fs);
    expect(h.db.get('statsRaw/2026-12-01')!.byGender.female.total).toBe(2);
    expect(h.db.get('stats/2026-12-01')!.byGender).toEqual({});
    expect(h.db.get('stats/2026-12-02')!.byGender.female.total).toBe(9);
    expect(h.kv.m.has('stats:raw:v1')).toBe(true);
    const before = h.kv.puts;
    await backfillRaw(h.env, fs);
    expect(h.kv.puts).toBe(before);
  });
  it('readRaw falls back to the public doc of a day that was not copied yet', async () => {
    h.db.put(`stats/${yesterday}`, old(3));
    expect((await readRaw(fsOf(h.env), yesterday))!.total).toBe(3);
    expect(publicStats({ total: 1, seed: 4, pub: 1 })).toEqual({ total: 1, byOption: {}, byCountry: {}, byCity: {}, byGender: {}, byAge: {} });
  });
});

describe('GET /v1/stats', () => {
  it('locks today until answered, filters small buckets, null for unknown and future days', async () => {
    h.db.put(`statsRaw/${today}`, old(3)); h.db.put(`statsRaw/${yesterday}`, old(5));
    const f = addDays(today, 1), none = addDays(today, -9);
    let r = await h.call('GET', `/v1/stats?days=${today},${yesterday},${f},${none}`, { as: 'anon:g' });
    expect(r.json.locked).toEqual([today]);
    expect(r.json.stats).toMatchObject({ [today]: null, [f]: null, [none]: null });
    expect(r.json.stats[yesterday].byCity['TR|Ankara'].total).toBe(5);
    h.db.put(`answers/${today}_g`, answer('g'));
    r = await h.call('GET', `/v1/stats?days=${today}`, { as: 'anon:g' });
    expect(r.json).toMatchObject({ locked: [], stats: { [today]: { total: 3, byCity: {}, byGender: {} } } });
  });
  it('validates', async () => {
    const many = Array.from({ length: 32 }, (_, i) => addDays(today, -i)).join();
    for (const d of ['', 'x', many]) expect((await h.call('GET', `/v1/stats?days=${d}`, { as: 'u' })).status).toBe(400);
    expect((await h.call('GET', `/v1/stats?days=${today}`)).status).toBe(401);
  });
});

describe('member answers and deletion', () => {
  beforeEach(() => { h.db.put(`questions/${today}`, choice()); h.db.put('users/elif', member()); });
  it('answer → raw, published copy and response agree', async () => {
    const r = await h.call('POST', '/v1/answers', { as: 'elif', body: { questionId: today, optionId: 'b' } });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ rank: 1, stats: { total: 1, byOption: { b: 1 }, byCity: {} }, answer: { status: 'visible', nickname: 'Elif' }, user: { totalAnswers: 1, streak: 1 } });
    expect(h.db.get(`stats/${today}`)!.total).toBe(1);
    expect((await h.call('POST', '/v1/answers', { as: 'elif', body: { questionId: today, optionId: 'b' } })).code).toBe('ALREADY_ANSWERED');
  });
  it('a failing publish does not fail the answer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    h.db.beforeCommit = (w) => { if (w.some((x: any) => x.update?.name.includes('/stats/'))) throw new Error('down'); };
    const r = await h.call('POST', '/v1/answers', { as: 'elif', body: { questionId: today, optionId: 'b' } });
    expect(r.status).toBe(200);
    expect(r.json.stats.total).toBe(1);
  });
  it('member without a stored country: IP country, counted for the country only', async () => {
    h.db.put('users/elif', member({ country: null, city: null, countrySource: undefined }));
    expect((await h.call('POST', '/v1/answers', { as: 'elif', body: { questionId: today, optionId: 'a' }, country: 'T1' })).code).toBe('LOCATION_REQUIRED');
    const r = await h.call('POST', '/v1/answers', { as: 'elif', body: { questionId: today, optionId: 'a' }, country: 'DE' });
    expect(r.json.answer).toMatchObject({ country: 'DE', city: null, countrySource: 'ip' });
    expect(h.db.get('users/elif')).toMatchObject({ country: 'DE', countrySource: 'ip' });
    expect(h.db.get(`statsRaw/${today}`)).toMatchObject({ byCountry: { DE: { total: 1 } }, byCity: {} });
  });
  it('deleting the account counts every day down, publishes, removes links and the suggester name', async () => {
    const days = [today, yesterday, '2026-12-03'];
    for (const d of days) { h.db.put(`answers/${d}_elif`, answer('elif', d)); h.db.put(`stats/${d}`, old(6)); }
    h.db.put('friendLinks/ABCDEFGHJK', { ownerUid: 'elif' });
    h.db.put('suggestions/s1', { uid: 'elif', questionId: '2027-01-01' });
    h.db.put('questions/2027-01-05', choice({ status: 'scheduled', suggestionId: 's1', suggestedBy: 'Elif' }));
    expect((await h.call('DELETE', '/v1/account', { as: 'elif' })).status).toBe(200);
    for (const d of days) { expect(h.db.get(`statsRaw/${d}`)!.total).toBe(5); expect(h.db.get(`stats/${d}`)!.total).toBe(5); }
    for (const p of ['answers/', 'users/', 'friendLinks/', 'suggestions/']) expect(h.db.paths(p)).toEqual([]);
    expect(h.db.get('questions/2027-01-05')!.suggestedBy).toBeNull();
  });
  it('an account with many liked answers stays within 50 subrequests', async () => {
    for (let i = 0; i < 200; i++) { const d = addDays(today, -i); h.db.put(`answers/${d}_elif`, answer('elif', d, { likes: 1 })); h.db.put(`statsRaw/${d}`, old(6)); h.db.put(`likes/${d}_elif_x`, { answerId: `${d}_elif`, uid: 'x' }); }
    h.db.put('likes/2026-12-01_other_x', { answerId: '2026-12-01_other', uid: 'x' });
    let n = 0;
    const f = h.db.fetch;
    vi.stubGlobal('fetch', (u: any, i: any) => { n++; return f(u, i); });
    expect((await h.call('DELETE', '/v1/account', { as: 'elif' })).status).toBe(200);
    expect(n).toBeLessThan(45);
    expect(h.db.paths('likes/')).toEqual(['likes/2026-12-01_other_x']);
    expect(h.db.paths('answers/')).toEqual([]);
  });
  it('a busy counter does not leave an answer behind', async () => {
    h.db.put(`answers/${today}_elif`, answer('elif')); h.db.put(`stats/${today}`, old(6));
    let fails = 3;
    const f = h.db.fetch;
    vi.stubGlobal('fetch', async (u: any, i: any) => (String(u).endsWith(':commit') && i.body.includes(`"delete":"projects/p/databases/(default)/documents/answers/`) && fails-- > 0 ? Response.json({ error: { status: 'ABORTED' } }, { status: 409 }) : f(u, i)));
    expect((await h.call('DELETE', '/v1/account', { as: 'elif' })).status).toBe(200);
    expect(h.db.paths('answers/')).toEqual([]);
    expect(h.db.get(`statsRaw/${today}`)!.total).toBe(5);
  });
});
