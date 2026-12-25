/** Pure rules behind services/errors.ts. */
export const MAX_PER_SESSION = 5;

/** Removes anything that could identify a person or open an account: e-mails, tokens, ids, query strings. */
export function scrub(s: string): string {
  return s
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/Expo(nent)?PushToken\[[^\]]*\]/g, '[token]')
    .replace(/\beyJ[\w-]+(\.[\w-]+){0,2}/g, '[token]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [token]')
    .replace(/\b[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, '[id]')
    .replace(/(https?:\/\/[^\s?#)]+)\?[^\s)]*/g, '$1?[query]')
    // Long strings mixing letters and digits (ids, keys). Plain long function names stay readable.
    .replace(/(?<![\w-])(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{20,}/g, '[id]')
    // Firebase uids are 28 letters/digits and in rare cases contain no digit.
    .replace(/\b(?=[A-Za-z]*[a-z][A-Z])[A-Za-z]{28}\b/g, '[id]')
    .replace(/\b\d{9,}\b/g, '[number]');
}

export interface ErrorReport {
  message: string;
  stack: string;
  screen: string;
  fatal: boolean;
}

export function buildReport(e: unknown, fatal: boolean, screen: string): ErrorReport {
  const err = e as { name?: unknown; message?: unknown; stack?: unknown } | null | undefined;
  const text = err && typeof err === 'object' && err.message != null ? `${err.name ? `${String(err.name)}: ` : ''}${String(err.message)}` : String(e);
  const stack = err && typeof err === 'object' && typeof err.stack === 'string' ? err.stack : '';
  return {
    message: scrub(text).slice(0, 300) || 'Unknown error',
    // Bounded before scrubbing: stacks can be huge and this runs while the app is failing.
    stack: scrub(stack.slice(0, 6000)).slice(0, 2000),
    screen: scrub(screen).slice(0, 60),
    fatal,
  };
}

/** At most MAX_PER_SESSION different errors per app session. */
export function createLimiter(max = MAX_PER_SESSION) {
  const seen = new Set<string>();
  return (message: string) => {
    if (seen.has(message) || seen.size >= max) return false;
    seen.add(message);
    return true;
  };
}
