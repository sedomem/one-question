import { describe, it, expect } from 'vitest';
import { isoWeekKey, lastWeekDays, daysAnswered, isSunday, digestText, isDormant, monthlyCounts, monthlyTop } from '../src/lib/digest';

describe('isoWeekKey', () => {
  it('basic', () => expect(isoWeekKey('2026-12-13')).toBe('2026-W50'));
  it('Mon/Sun same week', () => { expect(isoWeekKey('2026-12-07')).toBe('2026-W50'); });
  it('year boundary → previous year week 53', () => { expect(isoWeekKey('2021-01-01')).toBe('2020-W53'); expect(isoWeekKey('2026-12-31')).toBe('2026-W53'); });
  it('Dec 29 2025 belongs to 2026-W01', () => expect(isoWeekKey('2025-12-29')).toBe('2026-W01'));
});
describe('days answered', () => {
  it('window is 7 days ending today', () => { const w = lastWeekDays('2026-12-13'); expect(w[0]).toBe('2026-12-07'); expect(w[6]).toBe('2026-12-13'); });
  it('counts distinct in-window days', () =>
    expect(daysAnswered(['2026-12-06', '2026-12-07', '2026-12-07', '2026-12-13', '2026-12-14'], '2026-12-13')).toBe(2));
  it('isSunday', () => { expect(isSunday('2026-12-13')).toBe(true); expect(isSunday('2026-12-12')).toBe(false); });
});
describe('digest text / dormant', () => {
  it('tr', () => expect(digestText('tr', 5, 12)).toEqual({ title: 'Haftalık özetin 📊', body: 'Bu hafta 5/7 gün cevapladın. Serin: 12 🔥' }));
  it('en, no streak', () => expect(digestText('en', 3, 0).body).toBe('You answered 3/7 days this week.'));
  const at = new Date('2026-12-13T19:00:00Z');
  it('dormant only with 0 answers and stale lastSeen', () => {
    expect(isDormant(0, '2026-11-01T00:00:00Z', at)).toBe(true);
    expect(isDormant(0, undefined, at)).toBe(true);
    expect(isDormant(0, '2026-12-10T00:00:00Z', at)).toBe(false);
    expect(isDormant(2, undefined, at)).toBe(false);
  });
});
describe('monthly', () => {
  const answers = [
    { id: '2026-12-01_a', uid: 'a' }, { id: '2026-12-02_a', uid: 'a' }, { id: '2026-12-03_a' },
    { id: '2026-12-01_b', uid: 'b' }, { id: '2026-12-02_b', uid: 'b' }, { id: '2026-12-01_c', uid: 'c' },
  ];
  it('counts, falls back to id, sorts', () => expect(monthlyCounts(answers)).toEqual([{ uid: 'a', days: 3 }, { uid: 'b', days: 2 }, { uid: 'c', days: 1 }]));
  it('top filters banned / no nickname / missing and limits', () => {
    const users = new Map<string, any>([['a', { nickname: 'A', banned: true }], ['b', { nickname: 'B', country: 'TR' }], ['c', {}]]);
    expect(monthlyTop(monthlyCounts(answers), users)).toEqual([{ uid: 'b', nickname: 'B', country: 'TR', days: 2 }]);
    const all = new Map<string, any>([['a', { nickname: 'A' }], ['b', { nickname: 'B' }]]);
    expect(monthlyTop(monthlyCounts(answers), all, 1)).toHaveLength(1);
  });
});
