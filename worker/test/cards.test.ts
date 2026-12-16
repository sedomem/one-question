import { describe, it, expect } from 'vitest';
import { roundPct, buildCardData } from '../src/lib/cards';

describe('roundPct', () => {
  it('sums to 100', () => { expect(roundPct([1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(100); expect(roundPct([22178, 19767, 6268])).toEqual([46, 41, 13]); });
  it('handles zero', () => { expect(roundPct([0, 0])).toEqual([0, 0]); });
});
describe('buildCardData', () => {
  const q = { type: 'choice', text: { tr: 'S', en: 'Q' }, options: [{ id: 'a', tr: 'A', en: 'a' }, { id: 'b', tr: 'B', en: 'b' }], sponsor: { name: 'Sp' } };
  const stats = { total: 40, byOption: { a: 30, b: 10 }, byCountry: { TR: { total: 20, a: 15, b: 5 }, DE: { total: 4, a: 4 }, JP: { total: 16, a: 10, b: 6 } }, byCity: { 'TR|X': { total: 2 } } };
  it('keeps only countries with >=5 answers and exposes no other buckets', () => {
    const d = buildCardData('2026-12-16', q, stats);
    expect(d.countries.map((c) => c.code).sort()).toEqual(['JP', 'TR']);
    expect(d.countryCount).toBe(2);
    expect(d.options.map((o) => o.pct)).toEqual([75, 25]);
    expect(d.sponsor).toBe('Sp');
    expect(JSON.stringify(d)).not.toContain('byCity');
  });
  it('text type has no options/countries', () => {
    const d = buildCardData('x', { type: 'text', text: { tr: 'S' } }, { total: 9, byCountry: { TR: { total: 9 } } });
    expect(d.options).toEqual([]); expect(d.countries).toEqual([]); expect(d.countryCount).toBe(1); expect(d.total).toBe(9);
  });
  it('tolerates missing stats', () => { expect(buildCardData('x', q, undefined).total).toBe(0); });
});
