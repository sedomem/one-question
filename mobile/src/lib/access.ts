/** Which root screens a session may open, and where a closed one sends it. */
export interface Session {
  /** Firebase user, anonymous or not. */
  user: boolean;
  isAnonymous: boolean;
  isMember: boolean;
  guest: boolean;
  onboarded: boolean;
  meStatus: 'idle' | 'loading' | 'ready' | 'missing' | 'error';
}

/**
 * `home` is passed to every guard as its redirect. Without it expo-router falls back to the open route with the
 * shortest name, which is "sign-in" on a clean install. `home` itself is always open, so redirects cannot loop.
 */
export function access({ user, isAnonymous, isMember, guest, onboarded, meStatus }: Session) {
  // Guests (with or without an anonymous session) use the same screens; member-only ones show SignInGate.
  const inApp = isMember || (isAnonymous && meStatus === 'ready') || (!user && guest);
  const onboarding = !user && !guest && !onboarded;
  const signIn = !user || isAnonymous;
  const profileSetup = user && meStatus === 'missing';
  const home = inApp ? '/' : onboarding ? '/onboarding' : profileSetup && !isAnonymous ? '/profile-setup' : '/sign-in';
  return { inApp, onboarding, signIn, profileSetup, home } as const;
}
