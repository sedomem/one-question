import { describe, expect, it } from 'vitest';

import { countOf, headCount, isLow, leader, LOW_VOTES, pct, pctText, shareOf, trSuffix } from '../src/lib/votes';

const options = [{ id: 'a' as const }, { id: 'b' as const }, { id: 'c' as const }];

describe('low-vote threshold', () => {
  it('starts percentages at exactly 20', () => {
    expect(LOW_VOTES).toBe(20);
    expect([0, 1, 19].every(isLow)).toBe(true);
    expect(isLow(20)).toBe(false);
  });
});

describe('pct', () => {
  it('keeps 0 and 100 for nobody and everybody', () => {
    expect(pct(0, 500)).toBe(0);
    expect(pct(undefined, 500)).toBe(0);
    expect(pct(1, 500)).toBe(1);
    expect(pct(499, 500)).toBe(99);
    expect(pct(500, 500)).toBe(100);
    expect(pct(3, 0)).toBe(0);
  });
  it('puts the sign where the language wants it', () => {
    expect(pctText(62, 'tr')).toBe('%62');
    expect(pctText(62, 'en')).toBe('62%');
  });
});

describe('headCount', () => {
  it('recovers every count under the threshold from the rounded percentage', () => {
    for (let total = 1; total < LOW_VOTES; total++)
      for (let n = 0; n <= total; n++) expect(headCount(Math.round((n / total) * 100), total)).toBe(n);
  });
});

describe('leader', () => {
  it('is undefined on a tie or without votes', () => {
    expect(leader({ total: 3, a: 1, b: 2 }, options)).toBe('b');
    expect(leader({ total: 4, a: 2, b: 2 }, options)).toBeUndefined();
    expect(leader({ total: 0 }, options)).toBeUndefined();
    expect(leader(undefined, options)).toBeUndefined();
  });
});

describe('Turkish suffixes', () => {
  it.each([
    [0, "0'ı"], [1, "1'i"], [2, "2'si"], [3, "3'ü"], [4, "4'ü"], [5, "5'i"], [6, "6'sı"], [7, "7'si"], [8, "8'i"], [9, "9'u"],
    [10, "10'u"], [11, "11'i"], [16, "16'sı"], [19, "19'u"], [20, "20'si"], [30, "30'u"], [40, "40'ı"], [50, "50'si"], [60, "60'ı"],
    [62, "62'si"], [70, "70'i"], [80, "80'i"], [90, "90'ı"], [100, "100'ü"], [120, "120'si"], [1000, "1000'i"], [1000000, "1000000'u"],
  ])('possessive of %i', (n, text) => expect(trSuffix(n)).toBe(text));

  it.each([[1, "1'i"], [2, "2'yi"], [3, "3'ü"], [6, "6'yı"], [7, "7'yi"], [9, "9'u"], [20, "20'yi"], [50, "50'yi"], [100, "100'ü"]])(
    'accusative of %i',
    (n, text) => expect(trSuffix(n, 'accusative')).toBe(text),
  );

  it('is only used in Turkish', () => {
    expect(countOf(4, 'tr')).toBe("4'ü");
    expect(countOf(4, 'en')).toBe('4');
    expect(shareOf(62, 'tr')).toBe("%62'si");
    expect(shareOf(62, 'en')).toBe('62%');
  });
});
