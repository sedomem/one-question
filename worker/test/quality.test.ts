import { describe, it, expect } from 'vitest';
import { qualityTotal, balanceMetric, crossCulturalMetric, autoMetrics } from '../src/lib/quality';

describe('qualityTotal', () => {
  it('averages to 1 decimal', () => {
    expect(qualityTotal({ universality: 5, option_balance: 4, cross_cultural_difference: 3, discussion_potential: 4, shareability: 4, repeat_risk: 5 })).toBe(4.2);
    expect(qualityTotal({ universality: 1, option_balance: 1, cross_cultural_difference: 1, discussion_potential: 1, shareability: 1, repeat_risk: 1 })).toBe(1);
  });
});
describe('balanceMetric', () => {
  it('even split → 1', () => expect(balanceMetric({ a: 25, b: 25, c: 25, d: 25 }, 4)).toBe(1));
  it('all on one option → 0', () => expect(balanceMetric({ a: 10, b: 0 }, 2)).toBe(0));
  it('70/30 on 2 options → 0.6', () => expect(balanceMetric({ a: 70, b: 30 }, 2)).toBe(0.6));
  it('no votes → null', () => expect(balanceMetric({}, 3)).toBeNull());
  it('ignores junk values', () => expect(balanceMetric({ a: 'x', b: -3, c: 5 }, 3)).toBe(0));
});
describe('crossCulturalMetric', () => {
  const by = { a: 60, b: 40 };
  it('mean abs diff of leader share, countries >=5 only', () => {
    expect(crossCulturalMetric(by, { TR: { total: 10, a: 8, b: 2 }, DE: { total: 10, a: 4, b: 6 }, FR: { total: 4, a: 0, b: 4 } })).toBe(0.4);
  });
  it('mean over all pairs', () => {
    expect(crossCulturalMetric(by, { TR: { total: 10, a: 10 }, DE: { total: 10, a: 5 }, US: { total: 10, a: 0 } })).toBe(0.667);
  });
  it('fewer than 2 qualifying countries → null', () => {
    expect(crossCulturalMetric(by, { TR: { total: 10, a: 8 }, DE: { total: 2, a: 1 } })).toBeNull();
    expect(crossCulturalMetric(by, undefined)).toBeNull();
  });
});
describe('autoMetrics', () => {
  it('empty stats → nulls', () => expect(autoMetrics(undefined, 2)).toEqual({ balance: null, crossCultural: null, total: 0 }));
  it('combines', () => expect(autoMetrics({ total: 20, byOption: { a: 10, b: 10 }, byCountry: {} }, 2)).toEqual({ balance: 1, crossCultural: null, total: 20 }));
});
