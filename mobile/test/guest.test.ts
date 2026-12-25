import { describe, expect, it } from 'vitest';

import { cardAllowed, guestMe, isDeadSession, isExistingAccount, isUsedAppleCredential, keepMerge, mergeMe, mergeUsable } from '../src/lib/guestLogic';
import { pushTarget } from '../src/lib/pushLogic';
import type { Answer } from '../src/lib/types';

const D = '2026-12-25';
const answer = (questionId: string) => ({ questionId, optionId: 'a' }) as Answer;

describe('me', () => {
  it('fills a guest without a server document', () => {
    const m = guestMe('u1', 'tr', { answeredToday: false, todayAnswer: null } as never);
    expect(m).toMatchObject({ uid: 'u1', guest: true, lang: 'tr', streak: 0, totalAnswers: 0, answeredToday: false });
    expect(m.todayAnswer).toBeUndefined();
  });
  it('a late /me does not undo a fresh answer', () => {
    const now = { ...guestMe('u1', 'tr'), streak: 1, totalAnswers: 1, answeredToday: true, todayAnswer: answer(D) };
    expect(mergeMe(now, guestMe('u1', 'tr'), D)).toMatchObject({ answeredToday: true, streak: 1, totalAnswers: 1 });
  });
  it('a new day, another user and an empty start take the new data', () => {
    const old = { ...guestMe('u1', 'tr'), answeredToday: true, todayAnswer: answer('2026-12-24') };
    const next = guestMe('u1', 'tr');
    const other = guestMe('u2', 'tr');
    expect(mergeMe(old, next, D)).toBe(next);
    expect(mergeMe({ ...old, todayAnswer: answer(D) }, other, D)).toBe(other);
    expect(mergeMe(null, next, D)).toBe(next);
  });
});

it('classifies Firebase errors', () => {
  expect(isExistingAccount({ code: 'auth/credential-already-in-use' })).toBe(true);
  expect(isExistingAccount({ code: 'auth/network-request-failed' })).toBe(false);
  expect(isUsedAppleCredential({ code: 'auth/missing-or-invalid-nonce' })).toBe(true);
  expect(isDeadSession({ code: 'auth/user-token-expired' })).toBe(true);
  expect(isDeadSession(null)).toBe(false);
});

it('merge token: another account, within its lifetime', () => {
  const p = { token: 't', guestUid: 'g', expiresAt: 100 };
  expect(mergeUsable(p, 'm', 99)).toBe(true);
  expect(mergeUsable(p, 'm', 100)).toBe(false);
  expect(mergeUsable(p, 'g', 1)).toBe(false);
  expect(mergeUsable(p, undefined, 1)).toBe(false);
  expect(mergeUsable(null, 'm', 1)).toBe(false);
});

it('merge is retried after the profile or a temporary failure only', () => {
  expect(keepMerge(409, 'PROFILE_REQUIRED')).toBe(true);
  expect(keepMerge(0, 'NETWORK')).toBe(true);
  expect(keepMerge(503, '')).toBe(true);
  expect(keepMerge(409, 'NOT_A_GUEST')).toBe(false);
  expect(keepMerge(400, 'INVALID_GUESTTOKEN')).toBe(false);
});

it('a closed card comes back after its pause', () => {
  expect(cardAllowed(null, D, 3)).toBe(true);
  expect(cardAllowed('2026-12-23', D, 3)).toBe(false);
  expect(cardAllowed('2026-12-22', D, 3)).toBe(true);
});

it('notification taps', () => {
  expect(pushTarget({ type: 'friend_guess' })).toBe('/');
  expect(pushTarget({ type: 'daily', questionId: D })).toBe('/');
  expect(pushTarget({ type: 'weekly' })).toBeNull();
  expect(pushTarget(undefined)).toBeNull();
});
