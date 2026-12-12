import { describe, it, expect } from 'vitest';
import { normalizeCountry, answerStatPaths, COUNTRY_CODES } from '../src/lib/geo';

describe('geo', () => {
  it('validates ISO codes', () => {
    expect(normalizeCountry('tr')).toBe('TR');
    expect(normalizeCountry('xk')).toBe('XK');
    for (const bad of ['XX', 'ZZ', 'T1', 'TUR', '', 'T', 1, null, undefined]) expect(normalizeCountry(bad)).toBeNull();
    expect(COUNTRY_CODES.size).toBe(250);
  });
  const dims = { optionId: 'a', country: 'TR', city: 'Istanbul', gender: 'male', ageGroup: '18-24' };
  it('manual skips country/city buckets only', () => {
    const m = answerStatPaths(dims, 'manual');
    expect(m.some((p) => p.startsWith('byCountry') || p.startsWith('byCity'))).toBe(false);
    expect(m).toEqual(expect.arrayContaining(['total', 'byOption.a', 'byGender.male.total', 'byAge.`18-24`.total']));
  });
  it('gps/legacy keep all buckets', () => {
    for (const s of ['gps', undefined]) {
      const p = answerStatPaths(dims, s);
      expect(p).toContain('byCountry.TR.total');
      expect(p.some((x) => x.startsWith('byCity.'))).toBe(true);
    }
  });
});
