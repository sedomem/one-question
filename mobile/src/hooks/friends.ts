import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { api } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { type FriendLabels, reusableLink, withLabel } from '@/lib/friends';
import type { FriendLink, Lang } from '@/lib/types';
import { track } from '@/services/events';

const K = 'oq:friendLabels';
/** Focus and app-resume often fire together; one fetch is enough. */
const MIN_GAP = 10_000;

async function readLabels(): Promise<FriendLabels> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(K)) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

/** Call when the account is deleted: these are names the user typed about other people. */
export const clearFriendLabels = () => AsyncStorage.removeItem(K).catch(() => {});

/** The user's recent guess links with on-device labels. Refreshes on focus and when the app comes back from the share target. */
export function useFriendLinks(enabled: boolean, lang: Lang) {
  const [links, setLinks] = useState<FriendLink[]>([]);
  const [labels, setLabels] = useState<FriendLabels>({});
  const focused = useIsFocused();
  const last = useRef(0);
  const seq = useRef(0);

  const refresh = useCallback(async (force = false) => {
    if (!force && Date.now() - last.current < MIN_GAP) return;
    last.current = Date.now();
    const id = ++seq.current;
    try {
      const [r, l] = await Promise.all([api<FriendLink[]>(`/v1/friend/links?lang=${lang}`), readLabels()]);
      if (id !== seq.current) return;
      setLinks(r);
      setLabels(l);
    } catch {
      last.current = 0; // keep what is on screen, retry on the next focus
    }
  }, [lang]);

  useEffect(() => {
    if (!enabled || !focused) return;
    refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [enabled, focused, refresh]);

  /** Link to send for this question and (optional) name. The name is saved on the device only. */
  const linkFor = useCallback(
    async (questionId: string, label: string): Promise<string> => {
      const old = reusableLink(links, labels, questionId, label);
      if (old) return `${API_URL}/t/${old.code}`;
      const r = await api<{ code: string; url: string }>('/v1/friend/links', { method: 'POST', body: { questionId } });
      const next = withLabel(await readLabels(), r.code, label);
      await AsyncStorage.setItem(K, JSON.stringify(next)).catch(() => {});
      setLabels(next);
      setLinks((ls) => [{ code: r.code, questionId, guesses: [] }, ...ls]);
      track('friend_link_created');
      refresh(true);
      return r.url;
    },
    [links, labels, refresh],
  );

  return { links, labels, linkFor };
}
