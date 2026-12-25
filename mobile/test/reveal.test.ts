import { describe, expect, it } from 'vitest';

import { revealEn, revealTr } from '../src/i18n/ns-reveal';
import { HAPTICS, LAND_AT, lowShareLine, OPEN_AT, revealKind, TIMING, verdict } from '../src/lib/reveal';

const ids = (...x: ('a' | 'b' | 'c' | 'd')[]) => x.map((id) => ({ id }));
const ab = ids('a', 'b');
const abcd = ids('a', 'b', 'c', 'd');

describe('timing', () => {
  it('waits half a second and stays under a second and a half', () => {
    expect(TIMING.hold).toBe(500);
    expect(OPEN_AT).toBe(TIMING.recede + 500);
    expect(LAND_AT).toBeLessThan(1500);
  });
});

describe('revealKind', () => {
  it('is neutral below 20 answers, whatever the split', () => {
    expect(revealKind({ total: 19, a: 1, b: 18 }, ab, 'a')).toBe('neutral');
    expect(revealKind({ total: 1, a: 1 }, ab, 'a')).toBe('neutral');
  });
  it('separates majority and minority from 20 on', () => {
    expect(revealKind({ total: 20, a: 15, b: 5 }, ab, 'a')).toBe('majority');
    expect(revealKind({ total: 20, a: 15, b: 5 }, ab, 'b')).toBe('minority');
    expect(revealKind({ total: 500, a: 180, b: 120, c: 110, d: 90 }, abcd, 'a')).toBe('majority');
  });
  it('is neutral in a close race', () => {
    expect(revealKind({ total: 100, a: 51, b: 49 }, ab, 'a')).toBe('neutral');
    expect(revealKind({ total: 100, a: 51, b: 49 }, ab, 'b')).toBe('neutral');
  });
  it('gives the minority the strongest pattern', () => {
    expect(HAPTICS.minority.length).toBeGreaterThan(HAPTICS.majority.length);
    expect(HAPTICS.neutral).toHaveLength(1);
  });
});

describe('verdict', () => {
  const key = (total: number, a: number, today = true) => verdict({ total, a, b: total - a }, ab, 'a', 'tr', today).key;
  it('covers small totals', () => {
    expect(key(1, 1)).toBe('first');
    expect(key(1, 1, false)).toBe('onlyOne');
    expect(key(6, 1)).toBe('solo');
    expect(key(6, 4)).toBe('some');
    expect(key(6, 6)).toBe('all');
    expect(verdict({ total: 6, a: 4, b: 2 }, ab, 'a', 'tr', true).vars).toEqual({ n: 6, same: "4'ü" });
  });
  it('covers large totals', () => {
    expect(key(500, 310)).toBe('majority');
    expect(key(500, 60)).toBe('minority');
    expect(key(500, 1)).toBe('rare');
    expect(key(500, 250)).toBe('close');
    expect(verdict({ total: 500, a: 310, b: 190 }, ab, 'a', 'tr', true).vars).toEqual({ share: "%62'si" });
  });
});

describe('low share lines', () => {
  it('speaks for the sharer', () => {
    expect(lowShareLine({ total: 1, a: 1 }, ab, 'tr', 'a')).toMatchObject({ key: 'mineFirst', option: 'a' });
    expect(lowShareLine({ total: 6, a: 1, b: 5 }, ab, 'tr', 'a').key).toBe('mineSolo');
    expect(lowShareLine({ total: 6, a: 4, b: 2 }, ab, 'tr', 'a')).toMatchObject({ key: 'mineSome', vars: { n: 6, same: "4'ü" } });
    expect(lowShareLine({ total: 6, a: 6 }, ab, 'tr', 'a').key).toBe('mineAll');
  });
  it('names a leader only when there is one', () => {
    expect(lowShareLine({ total: 6, a: 2, b: 4 }, ab, 'en')).toMatchObject({ key: 'worldLead', option: 'b', vars: { same: '4' } });
    expect(lowShareLine({ total: 6, a: 3, b: 3 }, ab, 'en').key).toBe('worldTie');
    expect(lowShareLine({ total: 1, b: 1 }, ab, 'en')).toMatchObject({ key: 'worldOne', option: 'b' });
  });
});

describe('texts', () => {
  it('low-vote lines carry no percent sign and both languages use the same variables', () => {
    const vars = (s: string) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort();
    for (const k of Object.keys(revealEn) as (keyof typeof revealEn)[]) {
      expect(revealEn[k] + revealTr[k]).not.toMatch(/%|—/);
      expect(vars(revealTr[k])).toEqual(vars(revealEn[k]));
    }
  });
});
