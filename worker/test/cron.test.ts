import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
vi.mock('../src/lib/google', async (orig) => (await import('./helpers/google')).googleMock(orig as any));
import { choice, harness, member, today, yesterday } from './helpers/app';
import { app } from './helpers/routes';
import { dailyMetrics, dailyPush, leaderboards, scheduled } from '../src/cron';
import { addDays } from '../src/lib/util';

let h: ReturnType<typeof harness>;
beforeEach(() => { h = harness(app); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('20:00 reminder', () => {
  const at = new Date(`${today}T20:05:00Z`);
  const token = (lang: string) => ({ token: `ExponentPushToken[${lang}]`, lang, tz: 'UTC', notifHour: 10 });
  it('live streak of 2+ → streak text (guests too), otherwise the usual one', async () => {
    h.db.put(`questions/${today}`, choice());
    h.db.put('pushTokens/a', token('tr')); h.db.put('users/a', member({ streak: 4, lastAnswerDate: yesterday }));
    h.db.put('pushTokens/g', token('en')); h.db.put('users/g', { guest: true, streak: 2, lastAnswerDate: yesterday });
    h.db.put('pushTokens/b', token('tr')); h.db.put('users/b', member({ streak: 9, lastAnswerDate: addDays(today, -4) }));
    h.db.put('pushTokens/f', token('tr')); h.db.put('users/f', member({ streak: 6, lastAnswerDate: yesterday, freezes: 1 }));
    h.db.put('pushTokens/fe', token('en')); h.db.put('users/fe', member({ streak: 7, lastAnswerDate: addDays(today, -2), freezes: 2 }));
    h.db.put('pushTokens/n', token('en'));
    h.db.put('pushTokens/done', token('tr')); h.db.put('users/done', member({ streak: 5, lastAnswerDate: today })); h.db.put(`answers/${today}_done`, {});
    await dailyPush(h.env, at);
    expect(h.db.pushes.map((p) => p.title).sort()).toEqual(['🔥 4 günlük serin bu gece bitiyor', '🔥 Your 2-day streak ends tonight', '🔥 6 günlük serin seni bekliyor', '🔥 Your 7-day streak is waiting for you', 'Günün sorusunu kaçırma 🌍', 'Don\'t miss today\'s question 🌍'].sort());
  });
});

describe('dailyPush CPU', () => {
  it('builds the clock once per time zone, not once per token', async () => {
    h.db.put(`questions/${today}`, choice());
    for (let i = 0; i < 200; i++) h.db.put(`pushTokens/u${i}`, { token: `ExponentPushToken[${i}]`, lang: 'tr', tz: i % 2 ? 'Europe/Istanbul' : 'Europe/Berlin', notifHour: 10 });
    const f = vi.spyOn(Intl, 'DateTimeFormat');
    await dailyPush(h.env, new Date(`${today}T03:00:00Z`));
    expect(f.mock.calls.length).toBeLessThanOrEqual(4);
  });
});

describe('metrics and leaderboards', () => {
  it('counts guests separately; dau = app opens when measured', async () => {
    const at = new Date(`${today}T00:05:00Z`), y = new Date(`${yesterday}T12:00:00Z`);
    h.db.put('users/m', member({ createdAt: y })); h.db.put('users/g', { guest: true, createdAt: y, guestAt: y }); h.db.put('users/g2', { guest: true, createdAt: y, guestAt: y });
    h.db.put(`statsRaw/${yesterday}`, { total: 7, byCountry: { TR: { total: 7 } } });
    await dailyMetrics(h.env, at);
    expect(h.db.get(`metrics/${yesterday}`)).toMatchObject({ dau: 7, answers: 7, newUsers: 1, signups: 1, guests: 2, countries: 1 });
    h.db.put(`funnel/${yesterday}`, { ev: { open: 30 } });
    await dailyMetrics(h.env, at);
    expect(h.db.get(`metrics/${yesterday}`)).toMatchObject({ dau: 30, answers: 7 });
  });
  it('guests never appear and cannot push members off the boards', async () => {
    for (let i = 0; i < 70; i++) { h.db.put(`users/g${i}`, { guest: true, streak: 9, lastAnswerDate: today, totalAnswers: 50 }); for (const d of [`${today.slice(0, 7)}-01`, `${today.slice(0, 7)}-02`]) h.db.put(`answers/${d}_g${i}`, { questionId: d, uid: `g${i}`, status: 'guest' }); }
    h.db.put('users/elif', member({ streak: 1, lastAnswerDate: today, totalAnswers: 1 }));
    h.db.put(`answers/${today.slice(0, 7)}-01_elif`, { questionId: `${today.slice(0, 7)}-01`, uid: 'elif', status: 'visible', likes: 0, createdAt: new Date() });
    await leaderboards(h.env, new Date(`${today}T06:00:00Z`));
    const c = h.db.get('leaderboards/current')!;
    expect(c.topAnswerers.map((x: any) => x.uid)).toEqual(['elif']);
    expect(c.topStreaks.map((x: any) => x.uid)).toEqual(['elif']);
    expect(h.db.get('leaderboards/monthly')!.top.map((x: any) => x.uid)).toEqual(['elif']);
  });
  it('the monthly board is rebuilt every 6 hours only', async () => {
    await leaderboards(h.env, new Date(`${today}T07:00:00Z`));
    expect(h.db.get('leaderboards/current')).toBeTruthy();
    expect(h.db.get('leaderboards/monthly')).toBeUndefined();
    await leaderboards(h.env, new Date(`${today}T12:00:00Z`));
    expect(h.db.get('leaderboards/monthly')).toBeTruthy();
  });
  it('every tick publishes today and yesterday; the first one copies the history', async () => {
    h.db.put('stats/2026-12-01', { total: 1, byCity: { 'TR|X': { total: 1 } } });
    h.db.put(`statsRaw/${today}`, { total: 2 });
    await scheduled('*/15 * * * *', h.env, new Date());
    expect(h.db.get(`stats/${today}`)!.total).toBe(2);
    expect(h.db.get('stats/2026-12-01')!.byCity).toEqual({});
    expect(h.db.get('statsRaw/2026-12-01')!.byCity['TR|X'].total).toBe(1);
  });
  it('daily and hourly jobs run on an empty database', async () => {
    await scheduled('5 0 * * *', h.env, new Date());
    await scheduled('0 * * * *', h.env, new Date());
    expect(console.error).not.toHaveBeenCalled();
  });
});
