import type { ReactNode } from 'react';

/** TEMPORARY STUB (M3 branch only): M1's real one-time AI-provider consent replaces this file at merge. */
export function useAiConsent(): { ensure: () => Promise<boolean>; dialog: ReactNode } {
  return { ensure: async () => true, dialog: null };
}
