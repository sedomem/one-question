import { describe, expect, it } from 'vitest';

import { bestFriend, linkOutcome, newGuesses, recentLabels, reusableLink, seenCounts, withLabel } from '../src/lib/friends';
import type { FriendLink } from '../src/lib/types';

const link = (code: string, guesses: [boolean, boolean][] = [], questionId = 'q1'): FriendLink => ({
  code,
  questionId,
  guesses: guesses.map(([correct, same]) => ({ correct, same })),
});
const HIT: [boolean, boolean] = [true, false];
const MISS: [boolean, boolean] = [false, true];

describe('friends', () => {
  it('summarises a link', () => {
    expect(linkOutcome(link('x'))).toEqual({ guesses: 0, correct: 0, same: 0 });
    expect(linkOutcome(link('x', [HIT, MISS, [true, true]]))).toEqual({ guesses: 3, correct: 2, same: 2 });
  });
  it('names the best guesser only from 3 guesses, merging spellings of a name', () => {
    const links = [link('l1', [HIT]), link('l2', [HIT]), link('l3', [MISS]), link('l4', [HIT, HIT]), link('l5', [HIT, HIT, HIT])];
    const labels = { l1: 'Ayşe', l2: 'ayşe ', l3: 'AYŞE', l4: 'Can' }; // Can: 2 guesses, l5: no name
    expect(bestFriend(links, labels)).toEqual({ label: 'Ayşe', guesses: 3, correct: 2 });
    expect(bestFriend([link('l1', [MISS, MISS, MISS])], { l1: 'Ece' })).toBeNull();
    expect(bestFriend([], {})).toBeNull();
  });
  it('prefers the hit rate, then more guesses', () => {
    const links = [link('l1', [HIT, HIT, HIT, MISS]), link('l2', [HIT, HIT, HIT]), link('l3', [HIT, HIT, HIT, HIT])];
    expect(bestFriend(links, { l1: 'A', l2: 'B', l3: 'C' })?.label).toBe('C');
  });
  it('reuses only an unopened link of the same question and name', () => {
    const links = [link('l1', [HIT]), link('l2'), link('l3', [], 'q0'), link('l4')];
    const labels = { l1: 'Ece', l2: 'Ece', l3: 'Can' };
    expect(reusableLink(links, labels, 'q1', ' ece')?.code).toBe('l2');
    expect(reusableLink(links, labels, 'q1', 'Can')).toBeUndefined();
    expect(reusableLink(links, labels, 'q1', '')?.code).toBe('l4');
  });
  it('keeps labels short, bounded and listed once', () => {
    let l = {};
    for (let i = 0; i < 130; i++) l = withLabel(l, `c${i}`, `n${i}`);
    expect(Object.keys(l)).toHaveLength(100);
    expect(l).toHaveProperty('c129');
    expect(withLabel({}, 'c', '   ')).toEqual({});
    expect(withLabel({}, 'c', `  a  b ${'x'.repeat(50)}`)).toEqual({ c: `a b ${'x'.repeat(20)}` });
    expect(recentLabels([link('l1'), link('l2'), link('l3')], { l1: 'Ece', l2: 'ECE', l3: 'Can' })).toEqual(['Ece', 'Can']);
  });
  it('reports only guesses that were not shown yet', () => {
    const before = [link('l1', [HIT]), link('l2')];
    const seen = seenCounts(before);
    expect(seen).toEqual({ l1: 1 });
    expect(newGuesses(before, seen)).toEqual([]);
    const after = [link('l3', [HIT]), link('l1', [HIT, MISS]), link('l2')];
    expect(newGuesses(after, seen)).toEqual([link('l3', [HIT]), link('l1', [MISS])]);
    expect(newGuesses(after, seenCounts(after))).toEqual([]);
  });
});
