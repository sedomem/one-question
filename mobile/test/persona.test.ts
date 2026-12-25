import { describe, expect, it } from 'vitest';

import { featuresEn, featuresTr } from '../src/i18n/ns-features';
import { computePersona, type PersonaAnswer, summarizeWeek } from '../src/lib/persona';

const D = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
const TODAY = D(20);
/** n answers going back from `last`, `step` days apart. */
const answers = (n: number, o: { last?: number; step?: number; cats?: string[] } = {}): PersonaAnswer[] =>
  Array.from({ length: n }, (_, i) => ({ day: D((o.last ?? 20) - i * (o.step ?? 1)), optionId: 'a', category: o.cats?.[i % o.cats.length] }));
type DayStats = { total: number; byOption: { a?: number; b?: number } } | null;
const SAME = { total: 10, byOption: { a: 6, b: 4 } };
const DIFF = { total: 10, byOption: { a: 4, b: 6 } };
const RARE = { total: 10, byOption: { a: 1, b: 9 } };
const run = (as: PersonaAnswer[], per?: (i: number) => DayStats) =>
  computePersona(as, per ? Object.fromEntries(as.map((a, i) => [a.day, per(i)])) : {}, TODAY);

describe('computePersona', () => {
  it('shows progress before 7 answers', () => {
    expect(run([])).toMatchObject({ answered: 0, type: null });
    expect(run(answers(6), () => SAME)).toMatchObject({ answered: 6, type: null });
    expect(run(answers(7), () => SAME).type).toBe('pulse');
  });
  it('compares with the world', () => {
    expect(run(answers(10), () => DIFF).type).toBe('route');
    expect(run(answers(10), (i) => (i % 2 ? RARE : SAME)).type).toBe('rare');
    expect(run(answers(10), (i) => (i % 2 ? DIFF : SAME))).toMatchObject({ type: 'bridge', comparedDays: 10, sameDays: 5 });
  });
  it('a tie for first place counts as the majority', () => {
    expect(run(answers(7), () => ({ total: 6, byOption: { a: 3, b: 3 } })).type).toBe('pulse');
  });
  it('ignores days under 5 votes, missing days and stats without the own vote', () => {
    const per = (i: number) => (i < 3 ? SAME : i === 3 ? { total: 4, byOption: { a: 4 } } : i === 4 ? null : { total: 9, byOption: { b: 9 } });
    expect(run(answers(10), per)).toMatchObject({ comparedDays: 3, type: 'regular' });
  });
  it('falls back to rhythm and topics', () => {
    expect(run(answers(8)).type).toBe('regular');
    expect(run(answers(8, { last: 19 })).type).toBe('regular'); // today not answered yet
    expect(run(answers(8, { step: 2, cats: ['food', 'tech', 'money', 'travel'] })).type).toBe('explorer');
    // two spellings of one topic are one topic
    expect(run(answers(8, { step: 2, cats: ['food', 'Yemek', 'tech', 'Teknoloji'] })).type).toBe('spark');
    expect(run(answers(8, { step: 2 })).type).toBe('spark');
  });
});

describe('summarizeWeek', () => {
  it('counts only this week and finds the least shared different pick', () => {
    const as = answers(5);
    const stats = { [as[0].day]: SAME, [as[1].day]: DIFF, [as[2].day]: RARE, [as[4].day]: RARE };
    const week = as.slice(0, 4).map((a) => a.day);
    expect(summarizeWeek(as, stats, week)).toEqual({ same: 1, different: 2, rarest: { day: as[2].day, optionId: 'a' } });
    expect(summarizeWeek([], {}, week)).toEqual({ same: 0, different: 0, rarest: null });
  });
});

describe('copy', () => {
  it('has the same placeholders in both languages and no long dashes', () => {
    const flat = (o: object, p = ''): [string, string][] =>
      Object.entries(o).flatMap(([k, v]): [string, string][] => (typeof v === 'string' ? [[p + k, v]] : flat(v, `${p}${k}.`)));
    const vars = (s: string) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort();
    const tr = new Map(flat(featuresTr));
    for (const [k, en] of flat(featuresEn)) {
      expect(vars(tr.get(k)!), k).toEqual(vars(en));
      expect(en + tr.get(k), k).not.toMatch(/[—–]/);
    }
  });
});
