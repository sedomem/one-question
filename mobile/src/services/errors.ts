import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { api, ApiError } from '@/lib/api';
import { APP_VERSION } from '@/lib/config';
import { buildReport, createLimiter, type ErrorReport } from '@/lib/errorsLogic';
import { shouldRetry } from '@/lib/eventsLogic';
import { usageAllowed } from '@/services/events';

/** A fatal error usually kills the app before the request finishes: it is stored first and sent on the next start. */
const K_FATAL = 'oq:lastFatal';
const FATAL_WAIT_MS = 400;

const allow = createLimiter();
let screen = '';
let installed = false;

export const setErrorScreen = (s: string) => {
  screen = s;
};

async function send(r: ErrorReport & { version: string }): Promise<boolean> {
  try {
    await api('/v1/client-error', { method: 'POST', auth: false, body: { platform: Platform.OS, ...r } });
    return true;
  } catch (e) {
    return !shouldRetry(e instanceof ApiError ? e.status : 0);
  }
}

/** Reports an error without any user or device id, only with the usage counts switch on. Never throws. */
export async function reportError(e: unknown, fatal = false): Promise<void> {
  try {
    const r = { ...buildReport(e, fatal, screen), version: APP_VERSION };
    if (__DEV__ || !(await usageAllowed()) || !allow(r.message)) return;
    if (fatal) await AsyncStorage.setItem(K_FATAL, JSON.stringify(r));
    if ((await send(r)) && fatal) await AsyncStorage.removeItem(K_FATAL);
  } catch {
    /* reporting must never cause another error */
  }
}

async function sendStoredFatal() {
  try {
    const raw = await AsyncStorage.getItem(K_FATAL);
    if (raw && (!(await usageAllowed()) || (await send(JSON.parse(raw))))) await AsyncStorage.removeItem(K_FATAL);
  } catch {
    AsyncStorage.removeItem(K_FATAL).catch(() => {});
  }
}

/** Installs the global JS error handler and keeps calling the one that was there before. */
export function installErrorHandler(): void {
  if (installed) return;
  installed = true;
  sendStoredFatal();
  const previous = ErrorUtils.getGlobalHandler();
  let dying = false;
  ErrorUtils.setGlobalHandler((e, isFatal) => {
    if (__DEV__ || !isFatal || dying) {
      if (!dying) reportError(e, !!isFatal);
      previous?.(e, isFatal);
      return;
    }
    dying = true;
    // Short, bounded wait so the report is at least on disk before the app goes down.
    const wait = new Promise<void>((resolve) => setTimeout(resolve, FATAL_WAIT_MS));
    Promise.race([reportError(e, true), wait]).finally(() => previous?.(e, isFatal));
  });
}
