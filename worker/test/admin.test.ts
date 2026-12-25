import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
vi.mock('../src/lib/google', async (orig) => (await import('./helpers/google')).googleMock(orig as any));
const ai = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('../src/lib/ai', async (orig) => ({ ...(await orig<typeof import('../src/lib/ai')>()), adminAI: ai.fn }));
import { choice, harness, member, today, yesterday } from './helpers/app';
import { app } from './helpers/routes';
import { addDays } from '../src/lib/util';

let h: ReturnType<typeof harness>;
const A = { as: 'boss' };
const d1 = addDays(today, 1), d2 = addDays(today, 2);
beforeEach(() => { h = harness(app); h.db.put('admins/boss', {}); ai.fn.mockReset(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('funnel and client errors', () => {
  it('shape, order and range', async () => {
    h.db.put(`funnel/${today}`, { ev: { open: 2 }, evp: { ios: { open: 2 } }, updatedAt: new Date() });
    h.db.put(`funnel/${addDays(today, -60)}`, { ev: { open: 1 }, age: { d0: 1 } });
    h.db.put(`funnel/${addDays(today, -61)}`, { ev: { open: 1 } });
    expect((await h.call('GET', '/admin/funnel?days=61', A)).json).toEqual({ days: [
      { day: addDays(today, -60), ev: { open: 1 }, evp: { ios: {}, android: {} }, age: { d0: 1 } },
      { day: today, ev: { open: 2 }, evp: { ios: { open: 2 }, android: {} }, age: {} }] });
    expect((await h.call('GET', '/admin/funnel', A)).json.days).toHaveLength(1);
    expect((await h.call('GET', '/admin/funnel?days=62', A)).status).toBe(400);
    expect((await h.call('GET', '/admin/funnel', { as: 'someone' })).status).toBe(403);
  });
  it('client errors newest first', async () => {
    const e = { version: '2.3.0', platform: 'ios', message: 'm', stack: 's', screen: '/', fatal: true, count: 3, firstAt: new Date('2026-12-01T00:00:00Z') };
    h.db.put('clientErrors/a', { ...e, lastAt: new Date('2026-12-02T00:00:00Z') }); h.db.put('clientErrors/b', { ...e, lastAt: new Date('2026-12-03T00:00:00Z') });
    const r = (await h.call('GET', '/admin/client-errors', A)).json.errors;
    expect(r.map((x: any) => x.id)).toEqual(['b', 'a']);
    expect(Object.keys(r[0]).sort()).toEqual(['count', 'fatal', 'firstAt', 'id', 'lastAt', 'message', 'platform', 'screen', 'stack', 'version']);
  });
  it('metrics: today from raw counters, dau from app opens', async () => {
    h.db.put(`statsRaw/${today}`, { total: 3, byCity: { 'TR|X': { total: 1 } }, byCountry: { TR: { total: 3 } } });
    let r = (await h.call('GET', '/admin/metrics', A)).json;
    expect(r.metrics.at(-1)).toMatchObject({ answers: 3, dau: 3 });
    h.db.put(`funnel/${today}`, { ev: { open: 8 } });
    r = (await h.call('GET', '/admin/metrics', A)).json;
    expect(r.metrics.at(-1)).toMatchObject({ answers: 3, dau: 8 });
    expect(r.today.byCity['TR|X'].total).toBe(1);
  });
});

describe('suggestedBy', () => {
  const suggest = async (showName: unknown) => {
    h.db.put('users/elif', member());
    return h.call('POST', '/v1/suggestions', { as: 'elif', body: { text: 'Sabah mı akşam mı?', ...(showName === undefined ? {} : { showName }) } });
  };
  const schedule = async (id: string, date = d1) => h.call('POST', `/admin/suggestions/${id}`, { ...A, body: { action: 'schedule', date } });
  it('only with consent', async () => {
    expect((await suggest('yes')).status).toBe(400);
    for (const [v, by, date] of [[true, 'Elif', d1], [false, null, d2], [undefined, null, addDays(today, 3)]] as const) {
      const id = (await suggest(v)).json.id;
      expect(h.db.get(`suggestions/${id}`)!.showName).toBe(v === true);
      expect((await schedule(id, date)).json.question.suggestedBy).toBe(by);
      expect(h.db.get(`questions/${date}`)!.suggestedBy).toBe(by);
      expect(JSON.stringify(h.db.get(`questions/${date}`))).not.toContain('"elif"');
    }
  });
  it('never for a banned or deleted account; a ban removes it', async () => {
    const id = (await suggest(true)).json.id;
    h.db.put('users/elif', member({ banned: true }));
    expect((await schedule(id)).json.question.suggestedBy).toBeNull();
    h.db.put('users/elif', member());
    await schedule(id, d2);
    h.db.put('friendLinks/ABCDEFGHJK', { ownerUid: 'elif' });
    await h.call('POST', '/admin/users/elif', { ...A, body: { action: 'ban' } });
    expect(h.db.get(`questions/${d2}`)!.suggestedBy).toBeNull();
    expect(h.db.paths('friendLinks/')).toEqual([]);
  });
  it('PUT: omitted or any string keeps the stored name, null clears it', async () => {
    h.db.put(`questions/${d1}`, choice({ status: 'draft', suggestedBy: 'Elif' }));
    const put = async (o: object, day = d1) => { const r = await h.call('PUT', `/admin/questions/${day}`, { ...A, body: { ...choice({ status: 'draft' }), ...o } }); return r.status === 200 ? r.json.question.suggestedBy : r.status; };
    expect(await put({})).toBe('Elif');
    expect(await put({ suggestedBy: 'Elif' })).toBe('Elif');
    expect(await put({ suggestedBy: 'Mallory' })).toBe('Elif');
    expect(await put({ suggestedBy: 5 })).toBe(400);
    expect(await put({ suggestedBy: null })).toBeNull();
    expect(await put({ suggestedBy: 'Elif' })).toBeNull();
    expect(await put({ suggestedBy: 'Elif' }, d2)).toBeUndefined();
  });
  it('import with overwrite drops it', async () => {
    h.db.put(`questions/${d1}`, choice({ status: 'draft', suggestedBy: 'Elif', suggestionId: 's1' }));
    await h.call('POST', '/admin/questions/import', { ...A, body: { overwrite: true, questions: [{ id: d1, ...choice({ status: 'draft' }), suggestedBy: 'Elif' }] } });
    expect(h.db.get(`questions/${d1}`)).toMatchObject({ suggestedBy: null, suggestionId: null });
  });
});

describe('guests in moderation', () => {
  it('approve refuses answers without nickname; hide works; guest is a list filter', async () => {
    const id = `${today}_g1`;
    h.db.put(`answers/${id}`, { questionId: today, uid: 'g1', nickname: null, status: 'guest', optionId: 'a' });
    expect((await h.call('GET', `/admin/answers?questionId=${today}&status=guest`, A)).json.answers).toHaveLength(1);
    const act = (action: string) => h.call('POST', `/admin/moderation/${id}`, { ...A, body: { action } });
    expect(await act('approve')).toMatchObject({ status: 409, code: 'NO_NICKNAME' });
    expect(h.db.get(`answers/${id}`)!.status).toBe('guest');
    expect((await act('hide')).status).toBe(200);
    expect((await act('approve')).status).toBe(409);
  });
});

describe('POST /admin/ai/quotes/missing', () => {
  const fill = (limit?: number) => h.call('POST', '/admin/ai/quotes/missing', { ...A, body: limit ? { limit } : {} });
  beforeEach(() => { let n = 0; ai.fn.mockImplementation(async () => JSON.stringify({ tr: `Söz ${++n}`, en: `Quote ${n}` })); });
  it('fills only what is missing, in batches', async () => {
    const own = { tr: 'Var', en: 'Exists', approved: false, type: 'original' };
    h.db.put(`questions/${yesterday}`, choice({ status: 'archived' }));
    h.db.put(`questions/${today}`, choice({ quote: null }));
    h.db.put(`questions/${d1}`, choice({ status: 'scheduled', quote: own }));
    h.db.put(`questions/${d2}`, choice({ status: 'draft' }));
    h.db.put(`questions/${addDays(today, 3)}`, choice({ status: 'scheduled', quote: { tr: '', en: '' } }));
    let r = (await fill(2)).json;
    expect(r).toMatchObject({ updated: [{ id: today, quote: { tr: 'Söz 1', en: 'Quote 1', approved: true } }, { id: d2 }], remaining: 1 });
    r = (await fill()).json;
    expect(r.updated).toHaveLength(1);
    expect(r.remaining).toBe(0);
    expect((await fill()).json).toEqual({ updated: [], remaining: 0 });
    expect(h.db.get(`questions/${d1}`)!.quote).toEqual(own);
    expect(h.db.get(`questions/${yesterday}`)!.quote).toBeUndefined();
    expect((await fill(11)).status).toBe(400);
  });
  it('an edit made while the AI was working wins', async () => {
    h.db.put(`questions/${d1}`, choice({ status: 'draft' }));
    h.db.put(`questions/${d2}`, choice({ status: 'draft' }));
    const impl = ai.fn.getMockImplementation()!;
    ai.fn.mockImplementationOnce(async (...a: any[]) => { h.db.put(`questions/${d1}`, choice({ status: 'draft', quote: { tr: 'Benim', en: 'Mine' } })); return impl(...a); });
    expect((await fill()).json.updated.map((x: any) => x.id)).toEqual([d2]);
    expect(h.db.get(`questions/${d1}`)!.quote.tr).toBe('Benim');
  });
  it('reports the error when nothing could be generated', async () => {
    h.db.put(`questions/${d1}`, choice({ status: 'draft' }));
    ai.fn.mockResolvedValue('nonsense');
    expect((await fill()).code).toBe('AI_BAD_OUTPUT');
  });
});
