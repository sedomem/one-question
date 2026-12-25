import { describe, expect, it } from 'vitest';

import { access, type Session } from '../src/lib/access';

const none: Session = { user: false, isAnonymous: false, isMember: false, guest: false, onboarded: false, meStatus: 'idle' };
const anon = { user: true, isAnonymous: true, guest: true, onboarded: true };

describe('first screen', () => {
  it.each<[string, Partial<Session>, string]>([
    ['clean install', {}, '/onboarding'],
    ['guest from the welcome screen', { guest: true, onboarded: true }, '/'],
    ['welcome screen, "I have an account"', { onboarded: true }, '/sign-in'],
    ['signed out', { onboarded: true }, '/sign-in'],
    ['anonymous session', { ...anon, meStatus: 'ready' }, '/'],
    ['anonymous session the server does not know', { ...anon, meStatus: 'missing' }, '/sign-in'],
    ['member', { user: true, isMember: true, onboarded: true, meStatus: 'ready' }, '/'],
    ['member on a new phone', { user: true, isMember: true, meStatus: 'ready' }, '/'],
    ['profile missing', { user: true, onboarded: true, meStatus: 'missing' }, '/profile-setup'],
  ])('%s', (_, s, home) => expect(access({ ...none, ...s }).home).toBe(home));
});

it('the redirect target is open in every state, so guards cannot loop', () => {
  const bool = [false, true];
  for (const user of bool) for (const isAnonymous of bool) for (const isMember of bool) for (const guest of bool) for (const onboarded of bool)
    for (const meStatus of ['idle', 'loading', 'ready', 'missing', 'error'] as const) {
      if ((isAnonymous || isMember) && !user) continue; // cannot happen
      if (isMember && (isAnonymous || meStatus !== 'ready')) continue;
      // Shown before the navigator: boot screen, profile error. Ready without a profile does not exist: that is "missing".
      if (user && !isAnonymous && !isMember && meStatus !== 'missing') continue;
      const a = access({ user, isAnonymous, isMember, guest, onboarded, meStatus });
      const open = { '/': a.inApp, '/onboarding': a.onboarding, '/sign-in': a.signIn, '/profile-setup': a.profileSetup }[a.home];
      expect(open).toBe(true);
    }
});

it('sign-in opens over Today for guests, not for members', () => {
  expect(access({ ...none, guest: true, onboarded: true }).signIn).toBe(true);
  expect(access({ ...none, ...anon, meStatus: 'ready' }).signIn).toBe(true);
  expect(access({ ...none, user: true, isMember: true, meStatus: 'ready' }).signIn).toBe(false);
});
