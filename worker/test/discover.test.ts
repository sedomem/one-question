import { describe, it, expect } from 'vitest';
import { buildDiscover } from '../src/lib/discover';

const stats = {
  total: 100, byOption: { a: 60, b: 40 },
  byCountry: { TR: { total: 50, a: 40, b: 10 }, DE: { total: 40, a: 10, b: 30 }, FR: { total: 4, a: 4 }, US: { total: 6, a: 3, b: 3 } },
  byAge: { '55+': { total: 10, a: 2, b: 8 }, '18-24': { total: 20, a: 16, b: 4 }, '25-34': { total: 3, a: 3 } },
  byCity: { 'TR|Istanbul': { total: 30 }, 'TR|Izmir': { total: 4 }, 'DE|Berlin': { total: 35 } },
};

describe('buildDiscover', () => {
  const d = buildDiscover(stats, '2026-01-01', 'a', 'TR');
  it('options with integer pct', () => {
    expect(d.total).toBe(100);
    expect(d.options).toEqual([{ id: 'a', count: 60, pct: 60 }, { id: 'b', count: 40, pct: 40 }, { id: 'c', count: 0, pct: 0 }, { id: 'd', count: 0, pct: 0 }]);
  });
  it('mine', () => expect(d.mine).toEqual({ optionId: 'a', worldPct: 60, countryPct: 80 }));
  it('mine countryPct null when country below threshold or unknown', () => {
    expect(buildDiscover(stats, 'x', 'a', 'FR').mine?.countryPct).toBeNull();
    expect(buildDiscover(stats, 'x', 'a', null).mine?.countryPct).toBeNull();
    expect(buildDiscover(stats, 'x', null, 'TR').mine).toBeNull();
  });
  it('mostDifferent ranked, signed, privacy filtered', () => {
    expect(d.mostDifferent.map((r) => r.country)).toEqual(['DE', 'TR', 'US']);
    expect(d.mostDifferent[0]).toEqual({ country: 'DE', total: 40, optionId: 'b', diff: 35 });
    expect(d.mostDifferent[1].diff).toBe(20);
  });
  it('ages filtered and ordered youngest to oldest, ageGap', () => {
    expect(d.ages.map((a) => a.group)).toEqual(['18-24', '55+']);
    expect(d.ageGap).toEqual({ optionId: 'a', points: 60, a: '18-24', b: '55+' });
  });
  it('countries/cities >= PRIVACY_MIN sorted desc', () => {
    expect(d.countries).toEqual([{ code: 'TR', total: 50 }, { code: 'DE', total: 40 }, { code: 'US', total: 6 }]);
    expect(d.cities).toEqual([{ key: 'TR|Istanbul', total: 30 }, { key: 'DE|Berlin', total: 35 }].sort((a, b) => b.total - a.total));
  });
  it('empty stats', () => {
    const e = buildDiscover(undefined, 'x', 'a', 'TR');
    expect(e).toMatchObject({ total: 0, mine: null, mostDifferent: [], ages: [], ageGap: null, countries: [], cities: [] });
    expect(e.options.every((o) => o.count === 0 && o.pct === 0)).toBe(true);
  });
  it('ties are deterministic and zero diff dropped', () => {
    const t = buildDiscover({ total: 20, byOption: { a: 10, b: 10 }, byCountry: { BB: { total: 10, a: 5, b: 5 }, AA: { total: 10, a: 5, b: 5 } } }, 'x');
    expect(t.mostDifferent).toEqual([]);
    expect(t.countries.map((c) => c.code)).toEqual(['AA', 'BB']);
  });
});
