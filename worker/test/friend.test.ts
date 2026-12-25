import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import type { AppEnv, Env } from '../src/env';
import { decodeFields, encodeFields } from '../src/lib/fsvalue';
import { ApiError, addDays, dayId } from '../src/lib/util';

vi.mock('../src/lib/google', async (orig) => ({
  ...(await orig<typeof import('../src/lib/google')>()),
  accessToken: async () => 'tok',
  verifyIdToken: vi.fn(async (_e: unknown, t: string) => ({ uid: t })),
}));
const { verifyIdToken } = await import('../src/lib/google');
const { Firestore } = await import('../src/lib/firestore');
const { default: friendRoutes } = await import('../src/routes/friend');
const { default: appRoutes } = await import('../src/routes/app');
const F = await import('../src/lib/friend');

// ---------- tiny in-memory Firestore REST (real client code, real preconditions) ----------
const db = new Map<string, { data: Record<string, any>; v: number }>();
let ver = 0;
let pushes: any[] = [];
let queries: any[] = [];
let commitDelay: (() => Promise<void>) | null = null;
const put = (p: string, data: Record<string, any>) => db.set(p, { data, v: ++ver });
const ts = (v: number) => new Date(v).toISOString();
const rel = (n: string) => n.split('/documents/')[1];
const fail = (code: number, status: string) => Response.json({ error: { status, message: status } }, { status: code });
const cmp = (op: string, a: any, b: any) =>
  a !== undefined && ({ EQUAL: a === b, LESS_THAN: a < b, LESS_THAN_OR_EQUAL: a <= b, GREATER_THAN: a > b, GREATER_THAN_OR_EQUAL: a >= b } as Record<string, boolean>)[op];

function select(sq: any) {
  queries.push(sq);
  const filters = sq.where ? (sq.where.compositeFilter?.filters ?? [sq.where]).map((f: any) => f.fieldFilter) : [];
  const col = sq.from[0].collectionId;
  const val = (p: string, d: any, f: string) => (f === '__name__' ? p : d[f]);
  let rows = [...db].filter(([p]) => p.startsWith(col + '/')).filter(([p, r]) =>
    filters.every((f: any) => cmp(f.op, val(p, r.data, f.field.fieldPath), f.value.referenceValue ? rel(f.value.referenceValue) : decodeFields({ x: f.value }).x)));
  const o = sq.orderBy?.[0];
  if (o) rows.sort(([p, a], [q, b]) => (val(p, a.data, o.field.fieldPath) < val(q, b.data, o.field.fieldPath) ? -1 : 1) * (o.direction === 'DESCENDING' ? -1 : 1));
  if (sq.limit) rows = rows.slice(0, sq.limit);
  return rows;
}
async function fakeFetch(url: any, init: any = {}): Promise<Response> {
  const u = String(url);
  if (u.includes('exp.host')) {
    const b = JSON.parse(init.body);
    pushes.push(...b);
    return Response.json({ data: b.map(() => ({ status: 'ok' })) });
  }
  const body = init.body ? JSON.parse(init.body) : null;
  const wire = (p: string) => ({ name: `projects/p/databases/(default)/documents/${p}`, fields: encodeFields(db.get(p)!.data), updateTime: ts(db.get(p)!.v) });
  if (u.endsWith(':runQuery')) return Response.json(select(body.structuredQuery).map(([p]) => ({ document: wire(p) })));
  if (u.endsWith(':runAggregationQuery')) return Response.json([{ result: { aggregateFields: { n: { integerValue: String(select(body.structuredAggregationQuery.structuredQuery).length) } } } }]);
  if (u.endsWith(':batchGet')) return Response.json(body.documents.map((n: string) => (db.has(rel(n)) ? { found: wire(rel(n)) } : { missing: n })));
  if (u.endsWith(':commit')) {
    await commitDelay?.();
    for (const w of body.writes) {
      const cur = db.get(rel(w.update?.name ?? w.delete ?? w.transform.document));
      const pc = w.currentDocument;
      if (pc?.exists === true && !cur) return fail(404, 'NOT_FOUND');
      if (pc?.exists === false && cur) return fail(409, 'ALREADY_EXISTS');
      if (pc?.updateTime && (!cur || ts(cur.v) !== pc.updateTime)) return fail(400, 'FAILED_PRECONDITION');
    }
    for (const w of body.writes) {
      if (w.delete) { db.delete(rel(w.delete)); continue; }
      if (!w.update) continue;
      const p = rel(w.update.name);
      put(p, { ...(w.updateMask ? db.get(p)?.data : {}), ...decodeFields(w.update.fields) });
    }
    return Response.json({});
  }
  return db.has(rel(u)) ? Response.json(wire(rel(u))) : fail(404, 'NOT_FOUND');
}

const app = new Hono<AppEnv>();
app.route('/', friendRoutes);
app.route('/', appRoutes);
app.onError((e, c) => (e instanceof ApiError ? c.json({ error: { code: e.code, message: e.message } }, e.status as any) : c.json({ error: { code: 'INTERNAL', message: String(e) } }, 500)));

let env: Env & Record<string, any>;
let waits: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => void waits.push(p), passThroughOnException() {} } as any;
const call = async (method: string, path: string, o: { uid?: string; body?: unknown; ua?: string; al?: string } = {}) => {
  const r = await app.request('https://api.test' + path, {
    method,
    headers: { ...(o.uid ? { authorization: `Bearer ${o.uid}` } : {}), ...(o.ua ? { 'user-agent': o.ua } : {}), ...(o.al ? { 'accept-language': o.al } : {}), 'content-type': 'application/json', 'cf-connecting-ip': '1.2.3.4' },
    ...(o.body !== undefined ? { body: JSON.stringify(o.body) } : {}),
  }, env, ctx);
  await Promise.all(waits);
  return r;
};
const json = async (r: Response) => (await r.json()) as any;

const today = dayId();
const question = {
  status: 'live', type: 'choice', text: { tr: 'Sabah ilk <ne> içersin?', en: 'First drink in the morning?' },
  options: [{ id: 'a', tr: 'Kahve', en: 'Coffee' }, { id: 'b', tr: 'Çay', en: 'Tea' }, { id: 'c', tr: 'Su', en: 'Water' }],
};
beforeEach(() => {
  db.clear(); pushes = []; waits = []; queries = []; commitDelay = null;
  env = { FIREBASE_PROJECT_ID: 'p', API_ORIGIN: 'https://api.test' } as any;
  put(`questions/${today}`, question);
  put('users/elif', { nickname: 'Elif', lang: 'tr' });
  put(`answers/${today}_elif`, { questionId: today, uid: 'elif', optionId: 'b', status: 'visible' });
  vi.stubGlobal('fetch', fakeFetch);
  vi.mocked(verifyIdToken).mockClear();
});
afterEach(() => vi.unstubAllGlobals());
const makeLink = async (uid = 'elif', qid = today) => (await json(await call('POST', '/v1/friend/links', { uid, body: { questionId: qid } }))).code as string;
const linkOf = (code: string) => db.get(`friendLinks/${code}`)!.data;

describe('friend helpers', () => {
  it('codes are 10 base58 chars and unique', () => {
    const s = new Set(Array.from({ length: 500 }, () => F.friendCode()));
    expect(s.size).toBe(500);
    for (const c of s) expect(c).toMatch(/^[1-9A-HJ-NP-Za-km-z]{10}$/);
    expect(F.isFriendCode('0OIl000000')).toBe(false);
  });
  it('only the last 7 question days qualify', () => {
    expect(F.inLinkWindow(today, today)).toBe(true);
    expect(F.inLinkWindow(addDays(today, -6), today)).toBe(true);
    expect(F.inLinkWindow(addDays(today, -7), today)).toBe(false);
    expect(F.inLinkWindow(addDays(today, 1), today)).toBe(false);
  });
});

describe('POST /v1/friend/links', () => {
  it('creates a link document and returns code + url', async () => {
    const r = await call('POST', '/v1/friend/links', { uid: 'elif', body: { questionId: today } });
    expect(r.status).toBe(200);
    const b = await json(r);
    expect(b).toEqual({ code: expect.stringMatching(/^\w{10}$/), url: `https://api.test/t/${b.code}` });
    const d = linkOf(b.code);
    expect(d).toMatchObject({ ownerUid: 'elif', ownerName: 'Elif', lang: 'tr', questionId: today, optionId: 'b', guessCount: 0, lastGuess: null });
    expect(Date.parse(d.expiresAt) - Date.parse(d.createdAt)).toBe(14 * 86400_000);
    expect(vi.mocked(verifyIdToken)).toHaveBeenCalledTimes(1); // not re-processed by the authed sub-app
  });
  it('guests without a nickname can create; pending answers qualify', async () => {
    put('users/g', { guest: true, lang: 'en' });
    put(`answers/${today}_g`, { optionId: 'a', status: 'guest' });
    expect(linkOf(await makeLink('g'))).toMatchObject({ ownerName: null, lang: 'en' });
    put('users/p', { nickname: 'Pen' });
    put(`answers/${today}_p`, { optionId: 'a', status: 'pending' });
    expect((await call('POST', '/v1/friend/links', { uid: 'p', body: { questionId: today } })).status).toBe(200);
  });
  it('rejects the rest', async () => {
    const code = async (uid: string | undefined, questionId: unknown) => {
      const r = await call('POST', '/v1/friend/links', { uid, body: { questionId } });
      return [r.status, (await json(r)).error.code];
    };
    expect(await code(undefined, today)).toEqual([401, 'UNAUTHENTICATED']);
    expect(await code('elif', 'x/y')).toEqual([400, 'INVALID_QUESTIONID']);
    expect(await code('elif', addDays(today, -7))).toEqual([400, 'QUESTION_CLOSED']);
    expect(await code('elif', addDays(today, 1))).toEqual([400, 'QUESTION_CLOSED']);
    expect(await code('nobody', today)).toEqual([403, 'ANSWER_FIRST']);
    put('users/ban', { nickname: 'Ban', banned: true });
    put(`answers/${today}_ban`, { optionId: 'a', status: 'visible' });
    expect(await code('ban', today)).toEqual([403, 'BANNED']);
    const y = addDays(today, -1);
    put(`questions/${y}`, { ...question, type: 'text', options: undefined, status: 'archived' });
    put(`answers/${y}_elif`, { optionId: null, comment: 'x', status: 'visible' });
    expect(await code('elif', y)).toEqual([400, 'CHOICE_ONLY']);
    put(`questions/${y}`, { ...question, status: 'draft' });
    expect(await code('elif', y)).toEqual([404, 'QUESTION_NOT_LIVE']);
  });
  it('allows 20 links per user + question + day', async () => {
    for (let i = 0; i < 20; i++) await makeLink();
    const r = await call('POST', '/v1/friend/links', { uid: 'elif', body: { questionId: today } });
    expect([r.status, (await json(r)).error.code]).toEqual([429, 'LINK_LIMIT']);
  });
});

describe('POST /t/:code/guess', () => {
  it('returns the result and stores only correct/same', async () => {
    const code = await makeLink();
    const r = await call('POST', `/t/${code}/guess`, { body: { guess: 'b', own: 'a' } });
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(await json(r)).toEqual({ ownerOption: 'b', correct: true, same: false });
    const d = linkOf(code);
    expect(d.guessCount).toBe(1);
    expect(d.guesses).toEqual([{ correct: true, same: false, createdAt: expect.any(String) }]);
    expect(d.lastGuess).toEqual(d.guesses[0]);
  });
  it('error cases never include the answer', async () => {
    const code = await makeLink();
    const go = async (c: string, body: unknown) => {
      const r = await call('POST', `/t/${c}/guess`, { body });
      const t = await r.text();
      expect(t).not.toContain('ownerOption');
      return [r.status, JSON.parse(t).error.code];
    };
    expect(await go(code, { guess: 'z', own: 'a' })).toEqual([400, 'INVALID_GUESS']);
    expect(await go(code, { guess: 'a' })).toEqual([400, 'INVALID_OWN']);
    expect(await go(code, { guess: 'd', own: 'a' })).toEqual([400, 'INVALID_GUESS']); // question has a-c only
    expect(await go('zzzzzzzzzz', { guess: 'a', own: 'a' })).toEqual([404, 'LINK_NOT_FOUND']);
    expect(await go('..%2Fusers', { guess: 'a', own: 'a' })).toEqual([404, 'LINK_NOT_FOUND']);
    put(`friendLinks/${code}`, { ...linkOf(code), guessCount: 20 });
    expect(await go(code, { guess: 'a', own: 'a' })).toEqual([410, 'LINK_FULL']);
    put(`friendLinks/${code}`, { ...linkOf(code), guessCount: 0, expiresAt: new Date(Date.now() - 1000).toISOString() });
    expect(await go(code, { guess: 'a', own: 'a' })).toEqual([410, 'LINK_EXPIRED']);
  });
  it('cap holds under concurrency', async () => {
    const code = await makeLink();
    put(`friendLinks/${code}`, { ...linkOf(code), guessCount: 18, guesses: Array(18).fill({ correct: false, same: false, createdAt: 'x' }) });
    commitDelay = () => new Promise((r) => setTimeout(r, 1));
    const rs = await Promise.all(Array.from({ length: 5 }, () => call('POST', `/t/${code}/guess`, { body: { guess: 'a', own: 'a' } })));
    expect(rs.map((r) => r.status).sort()).toEqual([200, 200, 410, 410, 410]);
    expect(linkOf(code).guessCount).toBe(20);
    expect(linkOf(code).guesses).toHaveLength(20);
  });
  it('pushes the owner for the first 3 guesses only, in the token language', async () => {
    const code = await makeLink();
    put('pushTokens/elif', { token: 'ExponentPushToken[x]', lang: 'tr' });
    for (let i = 0; i < 4; i++) await call('POST', `/t/${code}/guess`, { body: { guess: 'a', own: 'a' } });
    expect(pushes).toHaveLength(3);
    expect(pushes[0]).toMatchObject({ body: 'Bir arkadaşın tahminini yaptı 👀 Bildi mi, gel bak.', data: { type: 'friend_guess' } });
  });
  it('uses RL_PUBLIC when bound', async () => {
    const code = await makeLink();
    const limit = vi.fn(async (_: { key: string }) => ({ success: false }));
    env.RL_PUBLIC = { limit };
    const r = await call('POST', `/t/${code}/guess`, { body: { guess: 'a', own: 'a' } });
    expect([r.status, (await json(r)).error.code]).toEqual([429, 'RATE_LIMITED']);
    expect(limit).toHaveBeenCalledWith({ key: 'friend:1.2.3.4' });
    expect((await call('GET', `/t/${code}`)).status).toBe(429);
    expect(linkOf(code).guessCount).toBe(0);
  });
});

describe('GET /v1/friend/links', () => {
  it('lists the newest 30 with guesses, bounded reads, no composite index', async () => {
    const code = await makeLink();
    await call('POST', `/t/${code}/guess`, { body: { guess: 'b', own: 'b' } });
    for (let i = 1; i <= 31; i++) {
      const at = new Date(Date.now() - i * 60_000).toISOString();
      put(`friendLinks/old${i}`, { ...linkOf(code), createdAt: at, ownerKey: F.ownerKey('elif', at), guesses: [] });
    }
    put('friendLinks/other', { ...linkOf(code), ownerUid: 'elif2', ownerKey: F.ownerKey('elif2', new Date().toISOString()) });
    queries = [];
    const l = await json(await call('GET', '/v1/friend/links', { uid: 'elif' }));
    expect(l).toHaveLength(30);
    expect(l[0]).toEqual({
      code, questionId: today, questionText: 'Sabah ilk <ne> içersin?',
      options: [{ id: 'a', tr: 'Kahve', en: 'Coffee', text: 'Kahve' }, { id: 'b', tr: 'Çay', en: 'Tea', text: 'Çay' }, { id: 'c', tr: 'Su', en: 'Water', text: 'Su' }],
      optionId: 'b', createdAt: expect.any(String), guesses: [{ correct: true, same: true, createdAt: expect.any(String) }],
    });
    expect(queries).toHaveLength(1);
    expect(queries[0].limit).toBe(30);
    expect(new Set(queries[0].where.compositeFilter.filters.map((f: any) => f.fieldFilter.field.fieldPath))).toEqual(new Set(['ownerKey']));
    expect((await json(await call('GET', '/v1/friend/links?lang=en', { uid: 'elif' })))[0].questionText).toBe('First drink in the morning?');
  });
});

describe('GET /t/:code', () => {
  const strip = (h: string, code: string) => h.replace(/nonce="[^"]+"/g, '').replaceAll(code, 'CODE');
  it('is byte-identical whatever the owner answered', async () => {
    const pages: string[] = [];
    for (const optionId of ['a', 'b', 'c']) {
      put(`answers/${today}_elif`, { optionId, status: 'visible' });
      const code = await makeLink();
      const r = await call('GET', `/t/${code}`);
      expect(r.status).toBe(200);
      pages.push(strip(await r.text(), code));
    }
    expect(pages[1]).toBe(pages[0]);
    expect(pages[2]).toBe(pages[0]);
  });
  it('sets strict headers and escapes everything', async () => {
    put('users/elif', { nickname: '</script><img src=x>', lang: 'tr' });
    const code = await makeLink();
    const r = await call('GET', `/t/${code}`);
    const h = await r.text();
    const nonce = /nonce="([^"]+)"/.exec(h)![1];
    const csp = r.headers.get('content-security-policy')!;
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain(`script-src 'nonce-${nonce}'`);
    expect(csp).not.toContain('unsafe');
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(r.headers.get('x-robots-tag')).toContain('noindex');
    expect(r.headers.get('referrer-policy')).toBe('no-referrer');
    expect(h).not.toContain('<img src=x>');
    expect(h).not.toContain('<ne>');
    expect(h).toContain('content="Sabah ilk &lt;ne&gt; içersin?"');
    expect(h).not.toMatch(/ (style|on\w+)="/); // would be blocked by the CSP
    expect((await (await call('GET', `/t/${code}`)).text())).not.toContain(nonce);
  });
  it('orders store buttons by device', async () => {
    env.APP_STORE_URL = 'https://apps.apple.com/app/id1';
    const code = await makeLink();
    const at = async (ua: string) => { const h = await (await call('GET', `/t/${code}`, { ua })).text(); return h.indexOf('apps.apple.com') - h.indexOf('play.google.com'); };
    expect(await at('iPhone')).toBeLessThan(0);
    expect(await at('Linux; Android 14')).toBeGreaterThan(0);
    expect(await (await call('GET', `/t/${code}`)).text()).toContain('utm_source%3Dfriend');
  });
  it('friendly pages for unknown, expired and full links', async () => {
    const un = await call('GET', '/t/zzzzzzzzzz', { al: 'tr-TR,tr;q=0.9' });
    expect(un.status).toBe(404);
    const uh = await un.text();
    expect(uh).toContain('Bu link bulunamadı');
    expect(uh).toContain('play.google.com');
    expect(await (await call('GET', '/t/nope', { al: 'en-US' })).text()).toContain('We couldn’t find this link');
    const code = await makeLink();
    put(`friendLinks/${code}`, { ...linkOf(code), guessCount: 20 });
    const full = await call('GET', `/t/${code}`);
    expect(full.status).toBe(200);
    expect(await full.text()).toContain('Bu link doldu');
    put(`friendLinks/${code}`, { ...linkOf(code), expiresAt: new Date(0).toISOString() });
    const ex = await call('GET', `/t/${code}`);
    expect(ex.status).toBe(410);
    expect(await ex.text()).toContain('Bu linkin süresi doldu');
  });
  it('database trouble gives a page, not JSON', async () => {
    const code = await makeLink();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', async () => fail(500, 'INTERNAL'));
    const r = await call('GET', `/t/${code}`);
    expect(r.status).toBe(503);
    expect(r.headers.get('content-type')).toContain('text/html');
  });
});

describe('maintenance exports', () => {
  const fs = () => new Firestore(env);
  it('deleteFriendLinksOf removes only that owner', async () => {
    const a = await makeLink();
    put('friendLinks/other', { ownerUid: 'x' });
    await F.deleteFriendLinksOf(fs(), 'elif');
    expect(db.has(`friendLinks/${a}`)).toBe(false);
    expect(db.has('friendLinks/other')).toBe(true);
    await F.deleteFriendLinksOf(fs(), 'elif');
  });
  it('moveFriendLinks transfers ownership, list and daily cap', async () => {
    const a = await makeLink();
    await F.moveFriendLinks(fs(), 'elif', 'new');
    expect(linkOf(a)).toMatchObject({ ownerUid: 'new', optionId: 'b' });
    expect((await json(await call('GET', '/v1/friend/links', { uid: 'new' }))).map((l: any) => l.code)).toEqual([a]);
    expect(await json(await call('GET', '/v1/friend/links', { uid: 'elif' }))).toEqual([]);
    expect(linkOf(a).ownerDay).toBe(F.ownerDay('new', today, today));
  });
  it('purgeExpiredFriendLinks drops only expired ones', async () => {
    const a = await makeLink();
    await F.purgeExpiredFriendLinks(fs(), new Date());
    expect(db.has(`friendLinks/${a}`)).toBe(true);
    await F.purgeExpiredFriendLinks(fs(), new Date(Date.now() + 15 * 86400_000));
    expect(db.has(`friendLinks/${a}`)).toBe(false);
  });
});

it('the result line does not quote an option twice', () => {
  const html = F.renderFriendHtml({ lang: 'tr', origin: 'https://x.test', nonce: 'n', android: true, link: { code: 'aaaaaaaaaa', ownerName: 'Elif', question: 'Soru?', options: [{ id: 'a', text: 'Evet' }] } });
  const put = new Function(`${html.match(/function put\(.*\}/)![0]};return put`)();
  expect(put('“{o}” dedi', '{o}', 'Evet')).toBe('“Evet” dedi');
  expect(put('“{o}” dedi', '{o}', '“Çok zekisin”')).toBe('“Çok zekisin” dedi');
});
