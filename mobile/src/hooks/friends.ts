import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { api } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { auth } from '@/lib/firebase';
import { type FriendLabels, newGuesses, reusableLink, seenCounts, type SeenGuesses, withLabel } from '@/lib/friends';
import type { FriendLink, Lang } from '@/lib/types';
import { track } from '@/services/events';

const K_LABELS = 'oq:friendLabels';
/** Guess counts already shown. The key exists once this device knows of any link: until then nothing is requested for new guesses. */
const K_SEEN = 'oq:friendSeen';

async function readObject<T extends object>(key: string): Promise<T | null> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
const write = (key: string, v: object) => AsyncStorage.setItem(key, JSON.stringify(v)).catch(() => {});

/** Call when the account is deleted: the labels are names the user typed about other people. */
export const clearFriendLabels = () => Promise.all([K_LABELS, K_SEEN].map((k) => AsyncStorage.removeItem(k))).catch(() => {});

/** Focus and app-resume often fire together, and two cards can show links: they share one request. */
const FRESH_MS = 10_000;
let shared: { key: string; at: number; links: Promise<FriendLink[]> } | null = null;
function fetchLinks(lang: Lang, force: boolean): Promise<FriendLink[]> {
  const key = `${auth.currentUser?.uid}|${lang}`;
  if (!force && shared?.key === key && Date.now() - shared.at < FRESH_MS) return shared.links;
  const entry = { key, at: Date.now(), links: api<FriendLink[]>(`/v1/friend/links?lang=${lang}`) };
  shared = entry;
  entry.links.catch(() => {
    if (shared === entry) shared = null; // retry on the next focus
  });
  return entry.links;
}

/** Runs `fn` when the screen gets focus and when the app returns to the foreground on it. */
function useOnVisible(fn: () => void, enabled = true) {
  const focused = useIsFocused();
  useEffect(() => {
    if (!enabled || !focused) return;
    fn();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && fn());
    return () => sub.remove();
  }, [enabled, focused, fn]);
}

/** The user's recent guess links with on-device labels. */
export function useFriendLinks(enabled: boolean, lang: Lang) {
  const [links, setLinks] = useState<FriendLink[]>([]);
  const [labels, setLabels] = useState<FriendLabels>({});
  const seq = useRef(0);

  const refresh = useCallback(
    async (force = false) => {
      const id = ++seq.current;
      try {
        const [r, l] = await Promise.all([fetchLinks(lang, force), readObject<FriendLabels>(K_LABELS)]);
        if (id !== seq.current) return;
        setLinks(r);
        setLabels(l ?? {});
        // Links made on another device: what is listed now is the starting point, not news.
        if (r.length && !(await readObject(K_SEEN))) await write(K_SEEN, seenCounts(r));
      } catch {
        /* keep what is on screen */
      }
    },
    [lang],
  );
  const onVisible = useCallback(() => void refresh(), [refresh]);
  useOnVisible(onVisible, enabled);

  /** Link to send for this question and (optional) name. The name is saved on the device only. */
  const linkFor = useCallback(
    async (questionId: string, label: string): Promise<string> => {
      const old = reusableLink(links, labels, questionId, label);
      if (old) return `${API_URL}/t/${old.code}`;
      const r = await api<{ code: string; url: string }>('/v1/friend/links', { method: 'POST', body: { questionId } });
      const next = withLabel((await readObject<FriendLabels>(K_LABELS)) ?? {}, r.code, label);
      await write(K_LABELS, next);
      if (!(await readObject(K_SEEN))) await write(K_SEEN, seenCounts(links));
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

/** Guesses that arrived since the user last dismissed them. Asks the server only when this device knows of a link. */
export function useNewGuesses(lang: Lang) {
  const { user } = useAuth();
  const [seen, setSeen] = useState<SeenGuesses | null>(null);
  const load = useCallback(() => void readObject<SeenGuesses>(K_SEEN).then(setSeen), []);
  useOnVisible(load);
  const { links, labels } = useFriendLinks(!!user && !!seen, lang);

  const dismiss = useCallback(() => {
    const next = seenCounts(links);
    setSeen(next);
    write(K_SEEN, next);
  }, [links]);

  return { fresh: user && seen ? newGuesses(links, seen) : [], labels, dismiss };
}
