import { describe, expect, it } from 'vitest';

import { addDays, computeStreak } from '../../worker/src/lib/util';
import { rescuableStreak, RESCUE_MIN_STREAK } from '../src/lib/streak';

const today = '2026-03-01'; // the two days before cross a month end
const me = (o: object) => ({ streak: 12, freezes: 0, answeredToday: false, lastAnswerDate: addDays(today, -2), ...o });

describe('rescuableStreak', () => {
  it('agrees with the server: shown exactly when one freeze turns a reset into streak+1', () => {
    for (const streak of [0, 1, 2, 12])
      for (const gap of [undefined, 0, 1, 2, 3, 10])
        for (const freezes of [0, 1, 3]) {
          const lastAnswerDate = gap === undefined ? undefined : addDays(today, -gap);
          const s = { streak, bestStreak: 20, lastAnswerDate, freezes };
          const lostNow = gap !== 0 && computeStreak(s, today).streak !== streak + 1;
          const savedByFreeze = computeStreak({ ...s, freezes: 1 }, today).streak === streak + 1;
          const expected = lostNow && savedByFreeze && streak >= RESCUE_MIN_STREAK ? streak : 0;
          expect(rescuableStreak(me({ streak, lastAnswerDate, freezes, answeredToday: gap === 0 }), today), JSON.stringify(s)).toBe(expected);
        }
  });
  it('is hidden after answering and for guests', () => {
    expect(rescuableStreak(me({}), today)).toBe(12);
    expect(rescuableStreak(me({ answeredToday: true }), today)).toBe(0);
    expect(rescuableStreak(me({ guest: true }), today)).toBe(0);
  });
});
