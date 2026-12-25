import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { api, ApiError } from '@/lib/api';
import { APP_VERSION } from '@/lib/config';
import { utcDate } from '@/lib/date';
import { BATCH_MAX, dropStale, type EventName, type EventsState, initState, record, shouldRetry, toPayload } from '@/lib/eventsLogic';
import { defaultUsage, initialUsage } from '@/lib/usageLogic';

export type { EventName } from '@/lib/eventsLogic';

const K = 'oq:events';
const K_USAGE = 'oq:usage';

let state: EventsState;
/** The "share anonymous usage counts" choice; null until a new user passes the welcome screen. */
let allowed: boolean | null = null;
let flushing = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<(v: boolean) => void>();

const region = () => getLocales()[0]?.regionCode;
const save = () => AsyncStorage.setItem(K, JSON.stringify(state)).catch(() => {});

/**
 * Starts at import time, before anything else writes to storage, so a person who updates
 * from an older version (their keys already exist) is not taken for a new install. Only reads.
 */
const ready: Promise<boolean> = AsyncStorage.getAllKeys()
  .then(async (keys) => {
    const [[, raw], [, usage]] = await AsyncStorage.multiGet([K, K_USAGE]);
    const r = initState(raw, keys.filter((k) => k !== K), utcDate());
    state = r.state;
    allowed = initialUsage(usage, r.isNew, region());
    return true;
  })
  .catch(() => false);

/** Resolves to the current choice; crash reports follow the same switch. */
export const usageAllowed = () => ready.then((ok) => ok && allowed === true);

async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    if (!(await usageAllowed())) return;
    // Development builds must not touch the production counters.
    state = { ...state, queue: __DEV__ ? [] : dropStale(state.queue, utcDate()) };
    while (allowed && state.queue.length) {
      const batch = state.queue.slice(0, BATCH_MAX);
      try {
        await api('/v1/events', {
          method: 'POST',
          auth: false,
          body: { platform: Platform.OS, version: APP_VERSION, events: toPayload(batch) },
        });
      } catch (e) {
        if (shouldRetry(e instanceof ApiError ? e.status : 0)) break;
      }
      // By identity: new events may have been queued (and old ones trimmed) while the request was running.
      state = { ...state, queue: state.queue.filter((x) => !batch.includes(x)) };
    }
    await save();
  } catch {
    /* measurement must never affect the app */
  } finally {
    flushing = false;
  }
}

const flushSoon = () => {
  clearTimeout(timer);
  timer = setTimeout(flush, 1500);
};

/** Anonymous daily counter (no user or device id). Never throws; each event counts once a day except friend_* and share_*. */
export function track(name: EventName, opts?: { age?: number }): void {
  const today = utcDate();
  usageAllowed()
    .then((ok) => {
      const next = ok ? record(state, name, today, opts?.age) : null;
      if (!next) return;
      state = next;
      save();
      flushSoon();
    })
    .catch(() => {});
}

/** Saves the choice. Off: nothing more is recorded or sent and the queue is emptied. */
export async function setUsage(v: boolean): Promise<void> {
  const ok = await ready;
  const firstChoice = ok && allowed === null;
  allowed = v;
  listeners.forEach((l) => l(v));
  AsyncStorage.setItem(K_USAGE, v ? '1' : '0').catch(() => {});
  if (!ok) return;
  if (!v) {
    clearTimeout(timer);
    // Without counts there is no first day either: switching on later must not look like a new install.
    state = { firstDay: null, sent: {}, queue: [] };
    await save();
  } else if (firstChoice) {
    // The person may have waited on the welcome screen past midnight.
    state = { ...state, firstDay: utcDate() };
    track('first_open');
    track('open');
  }
}

/** Switch state for the welcome screen and Settings (the region default until a choice is saved). */
export function useUsage(): boolean {
  const [on, setOn] = useState(() => allowed ?? defaultUsage(region()));
  useEffect(() => {
    let live = true;
    ready.then(() => live && allowed !== null && setOn(allowed));
    listeners.add(setOn);
    return () => {
      live = false;
      listeners.delete(setOn);
    };
  }, []);
  return on;
}

/** Counts an open now and on every return to the foreground (once per day); sends what is still queued. */
export function startEvents(): () => void {
  const open = () => {
    track('open');
    flushSoon();
  };
  open();
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') open();
    else if (s === 'background') flush();
  });
  return () => sub.remove();
}
