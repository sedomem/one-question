import { api } from '@/lib/api';
import type { MeResponse } from '@/lib/types';

import { type RewardKind, showRewarded } from './ads';

export type RewardOutcome = 'credited' | 'pending' | 'dismissed' | 'failed';

/** Shows a rewarded ad, then polls /v1/me (~10s) until the SSV callback credits the reward. */
export async function earnReward(kind: RewardKind, me: MeResponse, onMe: (m: MeResponse) => void): Promise<RewardOutcome> {
  const r = await showRewarded(kind, me.uid);
  if (r !== 'earned') return r;
  const field = kind === 'suggest' ? 'suggestCredits' : 'freezes';
  const before = me[field] ?? 0;
  for (let i = 0; i < 6; i++) {
    await new Promise((res) => setTimeout(res, i === 0 ? 1000 : 1800));
    try {
      const m = await api<MeResponse>('/v1/me');
      onMe(m);
      if ((m[field] ?? 0) > before) return 'credited';
    } catch {
      /* keep polling */
    }
  }
  return 'pending';
}
