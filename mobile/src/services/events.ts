import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';

import { api, ApiError } from '@/lib/api';
import { APP_VERSION } from '@/lib/config';
import { utcDate } from '@/lib/date';
import { BATCH_MAX, dropStale, type EventName, type EventsState, initState, record, shouldRetry, toPayload } from '@/lib/eventsLogic';

export type { EventName } from '@/lib/eventsLogic';

const K = 'oq:events';

let state: EventsState;
let flushing = false;
let timer: ReturnType<typeof setTimeout> | undefined;

const save = () => AsyncStorage.setItem(K, JSON.stringify(state)).catch(() => {});

/**
 * Starts at import time, before anything else writes to storage, so a person who updates
 * from an older version (their keys already exist) is not counted as a first open.
 */
const ready: Promise<boolean> = AsyncStorage.getAllKeys()
  .then(async (keys) => {
    const raw = await AsyncStorage.getItem(K);
    const r = initState(raw, keys.filter((k) => k !== K), utcDate());
    state = r.state;
    if (r.isNew) state = record(state, 'first_open', utcDate()) ?? state;
    await save();
    return true;
  })
  .catch(() => false);

async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    if (!(await ready)) return;
    state = { ...state, queue: dropStale(state.queue, utcDate()) };
    // Development builds must not touch the production counters.
    if (__DEV__) state = { ...state, queue: [] };
    while (state.queue.length) {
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

/** Anonymous daily counter (no user or device id). Never throws; each event counts once a day except friend_* and share_*. */
export function track(name: EventName, opts?: { age?: number }): void {
  const today = utcDate();
  ready
    .then((ok) => {
      if (!ok) return;
      const next = record(state, name, today, opts?.age);
      if (!next) return;
      state = next;
      save();
      clearTimeout(timer);
      timer = setTimeout(flush, 1500);
    })
    .catch(() => {});
}

/** Counts an open now and on every return to the foreground (once per day); sends what is still queued. */
export function startEvents(): () => void {
  const open = () => {
    track('open');
    clearTimeout(timer);
    timer = setTimeout(flush, 1500);
  };
  open();
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') open();
    else if (s === 'background') flush();
  });
  return () => sub.remove();
}
