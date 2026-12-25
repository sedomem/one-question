import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
vi.mock('../src/lib/google', async (orig) => (await import('./helpers/google')).googleMock(orig as any));
import { harness, today } from './helpers/app';
import { app } from './helpers/routes';
import { countEvents, EVENT_NAMES, maskPii, PUBLIC_WRITES_MAX, saveClientError } from '../src/lib/events';
import { fsOf } from '../src/lib/domain';

let h: ReturnType<typeof harness>;
beforeEach(() => { h = harness(app); });
afterEach(() => vi.unstubAllGlobals());
const send = (body: unknown) => h.call('POST', '/v1/events', { body });
const ev = (events: unknown, o = {}) => send({ platform: 'ios', version: '2.3.0', events, ...o });

describe('POST /v1/events', () => {
  it('adds up daily totals without any identifier', async () => {
    expect(await ev([{ name: 'first_open' }, { name: 'open', age: 0 }, { name: 'share_open' }, { name: 'share_open' }])).toMatchObject({ status: 204, json: null });
    await ev([{ name: 'open', age: 1 }, { name: 'open', age: 5 }, { name: 'open' }], { platform: 'android' });
    const d = h.db.get(`funnel/${today}`)!;
    expect(d).toMatchObject({ ev: { first_open: 1, open: 4, share_open: 2 }, evp: { ios: { open: 1 }, android: { open: 3 } }, age: { d0: 1, d1: 1 } });
    expect(Object.keys(d).sort()).toEqual(['age', 'ev', 'evp', 'n', 'updatedAt']);
    expect(Object.keys(d.age)).toEqual(['d0', 'd1']);
  });
  it('ignores unknown names, writes nothing when nothing is left', async () => {
    expect((await ev([{ name: 'constructor' }, { name: 'a.b' }])).status).toBe(204);
    expect((await ev([])).status).toBe(204);
    expect(h.db.commits).toHaveLength(0);
    expect(EVENT_NAMES).toHaveLength(19);
  });
  it('validates', async () => {
    for (const b of [{}, { platform: 'web', version: '1', events: [] }, { platform: 'ios', version: '1', events: Array(21).fill({ name: 'open' }) }, { platform: 'ios', version: '1', events: [1] }, { platform: 'ios', version: '1', events: [{ name: 'open', age: 401 }] }])
      expect((await send(b)).status).toBe(400);
    expect((await ev([{ name: 'open', pad: 'x'.repeat(20_000) }])).status).toBe(413);
  });
  it('rate limit per IP when the binding exists', async () => {
    const keys: string[] = [];
    (h.env as any).RL_PUBLIC = { limit: async ({ key }: any) => { keys.push(key); return { success: false }; } };
    expect((await ev([{ name: 'open' }])).code).toBe('RATE_LIMITED');
    await h.call('POST', '/v1/client-error', { body: {} });
    expect(keys).toEqual(['events:1.2.3.4', 'error:1.2.3.4']);
  });
});

describe('daily limits (Firestore quota)', () => {
  const at = (ip: string, path = '/v1/events', body: unknown = { platform: 'ios', version: '2.3.0', events: [{ name: 'open' }] }) => h.call('POST', path, { ip, body });
  it('one network: capped per day without any KV write; an IPv6 customer cannot rotate addresses', async () => {
    for (let i = 0; i < 500; i++) await at(`2a02:1:2:3::${i.toString(16)}`);
    expect((await at('2a02:1:2:3:ffff::1')).code).toBe('RATE_LIMITED');
    expect(h.db.get(`funnel/${today}`)!.ev.open).toBe(500);
    for (let i = 0; i < 100; i++) await at('7.7.7.7', '/v1/client-error', { platform: 'ios', version: '1', message: `m${i}` });
    expect((await at('7.7.7.7', '/v1/client-error', { platform: 'ios', version: '1', message: 'x' })).code).toBe('RATE_LIMITED');
    expect((await at('7.7.7.7')).status).toBe(204); // separate per endpoint
    expect(h.kv.puts).toBe(0);
  });
  it('a guest token cannot register push tokens or countries without end', async () => {
    const reg = () => h.call('POST', '/v1/push/register', { as: 'anon:g', ip: '8.8.4.4', body: { token: 'ExponentPushToken[x]', platform: 'ios', lang: 'tr', tz: 'UTC' } });
    for (let i = 0; i < 200; i++) await reg();
    expect((await reg()).code).toBe('RATE_LIMITED');
  });
  it('all networks together: stops at PUBLIC_WRITES_MAX writes a day and starts again the next day', async () => {
    const fs = fsOf(h.env), d = '2030-01-01', open = new Map([['ev.open', 1]]);
    h.db.put(`funnel/${d}`, { n: PUBLIC_WRITES_MAX - 3 });
    await saveClientError(fs, d, { platform: 'ios', version: '1', message: 'm', stack: '', screen: '', fatal: false }); // 2 writes
    expect(h.db.get(`funnel/${d}`)!.n).toBe(PUBLIC_WRITES_MAX - 1);
    await countEvents(fs, d, open);
    const n = h.db.commits.length;
    await expect(countEvents(fs, d, open)).rejects.toMatchObject({ status: 429 });
    expect(h.db.commits.length).toBe(n);
    await countEvents(fs, '2030-01-02', open);
  });
});

describe('POST /v1/client-error', () => {
  const err = (o = {}) => h.call('POST', '/v1/client-error', { body: { platform: 'android', version: '2.3.0', message: 'x is undefined', stack: 'TypeError: x is undefined\n at foo (index.js:1:2)\n at bar', screen: '/today', fatal: false, ...o } });
  it('groups the same error', async () => {
    expect((await err()).status).toBe(204);
    await err({ fatal: true, stack: 'TypeError: x is undefined\n at foo (index.js:1:2)\n at other' });
    await err({ version: '2.3.1' });
    const docs = h.db.paths('clientErrors/').map((p) => h.db.get(p)!);
    expect(docs.map((d) => d.count).sort()).toEqual([1, 2]);
    expect(docs.find((d) => d.count === 2)).toMatchObject({ fatal: true, platform: 'android', screen: '/today' });
  });
  it('parallel first reports are both counted', async () => {
    await Promise.all([err(), err()]);
    expect(h.db.get(h.db.paths('clientErrors/')[0])!.count).toBe(2);
  });
  it('masks, trims, validates', async () => {
    await err({ message: 'mail a.b@x.com ' + 'y '.repeat(400), stack: 'z '.repeat(5000).slice(0, 9000) });
    const d = h.db.get(h.db.paths('clientErrors/')[0])!;
    expect(d.message).toMatch(/^mail \[email\]/);
    expect(d.message.length).toBeLessThanOrEqual(300);
    expect(d.stack.length).toBeLessThanOrEqual(2000);
    expect((await err({ message: '' })).status).toBe(400);
    expect((await err({ platform: 'x' })).status).toBe(400);
    expect((await err({ stack: 5 })).status).toBe(400);
  });
  it.each([
    ['ali@x.com failed', '[email] failed'], ['uid AbCdEfGhIjKlMnOpQrStUvWxYz12', 'uid [id]'], ['uid AbCdEfGhIjKlMnOpQrStUvWxYzab', 'uid [id]'],
    ['ExponentPushToken[abc-DEF]', '[token]'], ['Bearer abc.def', 'Bearer [token]'], ['t eyJhbGciOi.eyJzdWIi.sig-1', 't [token]'],
    ['GET https://a.b/c?token=1&x=2 fail', 'GET https://a.b/c fail'], ['from 10.0.0.12', 'from [ip]'], ['tel +90 532 123 45 67', 'tel [number]'],
    ['TypeError: undefined is not a function (index.android.bundle:1:1234567)', 'TypeError: undefined is not a function (index.android.bundle:1:1234567)'],
    ['at commitPassiveMountEffects', 'at commitPassiveMountEffects'],
  ])('maskPii %s', (a, b) => expect(maskPii(a)).toBe(b));
});
