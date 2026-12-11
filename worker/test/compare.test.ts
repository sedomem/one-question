import { describe, it, expect } from 'vitest';
import { compareStats, popularCountries, percentages } from '../src/lib/compare';

const stats = {
  total: 100, byOption: { a: 50, b: 25, c: 15, d: 10 },
  byCountry: {
    TR: { total: 10, a: 7, b: 1, c: 1, d: 1 },
    DE: { total: 4, a: 4, b: 0, c: 0, d: 0 },
    US: { total: 6, a: 1, b: 3, c: 1, d: 1 },
    FR: { total: 5, a: 5, b: 0, c: 0, d: 0 },
  },
  byAge: { '18-24': { total: 3, a: 3 }, '25-34': { total: 20, a: 5, b: 5, c: 5, d: 5 } },
  byCity: { 'TR|Izmir': { total: 8, a: 1, b: 1, c: 3, d: 3 } },
};

describe('compare', () => {
  it('rounds to integer percentages', () => expect(percentages({ a: 1, b: 1, c: 1, d: 0 })).toEqual({ a: 33, b: 33, c: 33, d: 0 }));
  it('world average when b omitted', () => {
    const r = compareStats(stats, '2026-12-01', 'country', 'TR')!;
    expect(r.b).toEqual({ key: 'world', total: 100 });
    expect(r.options[0]).toEqual({ id: 'a', aPct: 70, bPct: 50, diff: 20 });
    expect(r.mostDifferent).toBe('a');
  });
  it('country vs country', () => {
    const r = compareStats(stats, '2026-12-01', 'country', 'TR', 'US')!;
    expect(r.options.find((o) => o.id === 'b')).toEqual({ id: 'b', aPct: 10, bPct: 50, diff: -40 });
    expect(r.mostDifferent).toBe('a');
  });
  it('privacy: side below PRIVACY_MIN or missing -> null', () => {
    expect(compareStats(stats, 'q', 'country', 'DE')).toBeNull();
    expect(compareStats(stats, 'q', 'country', 'TR', 'DE')).toBeNull();
    expect(compareStats(stats, 'q', 'age', '18-24')).toBeNull();
    expect(compareStats(stats, 'q', 'country', 'ZZ')).toBeNull();
    expect(compareStats(stats, 'q', 'country', 'TR', '__proto__')).toBeNull();
  });
  it('exactly PRIVACY_MIN passes; city works', () => {
    expect(compareStats(stats, 'q', 'country', 'FR')).not.toBeNull();
    expect(compareStats(stats, 'q', 'city', 'TR|Izmir')!.mostDifferent).toBe('a');
  });
  it('world with too few answers -> null', () => expect(compareStats({ total: 3, byOption: { a: 3 }, byCountry: { TR: { total: 5, a: 5 } } }, 'q', 'country', 'TR')).toBeNull());
  it('popular: top by share, threshold applied, limit 5', () => {
    const p = popularCountries(stats, 'a');
    expect(p.map((x) => x.country)).toEqual(['FR', 'TR', 'US']);
    expect(p[1]).toEqual({ country: 'TR', total: 10, pct: 70 });
    expect(popularCountries(stats, 'a', 1)).toHaveLength(1);
  });
});
