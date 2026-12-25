// Anonymous product counters (funnel/{UTC day}) and client error reports. No user, device or IP data is stored.
import { inc, type FieldTransform, type Firestore, type Write } from './firestore';
import { Ts } from './fsvalue';
import { ApiError, bad, chunk, int, obj, oneOf, str, addDays, dayId } from './util';

export const EVENT_NAMES = [
  'first_open', 'open', 'onboarding_done', 'option_tap', 'answer_guest', 'answer_member', 'reveal_view', 'signup_view', 'signup_done',
  'share_open', 'share_done', 'friend_link_created', 'friend_link_opened', 'friend_guess', 'persona_view', 'persona_share',
  'push_prompt', 'push_granted', 'widget_open',
] as const;
export const EVENTS_MAX = 20;
const PLATFORMS = ['ios', 'android'] as const;
const AGES = new Set([0, 1, 2, 3, 7, 14, 30]);

/** Increments per field path of funnel/{day}. Unknown names are ignored (newer app, older server); a malformed body is a 400. */
export function parseEvents(body: Record<string, unknown>): Map<string, number> {
  const platform = oneOf(body.platform, PLATFORMS, 'platform')!;
  str(body.version, 'version', { max: 30 });
  if (!Array.isArray(body.events) || body.events.length > EVENTS_MAX) throw bad('INVALID_EVENTS', `events must be an array of at most ${EVENTS_MAX}`);
  const n = new Map<string, number>();
  const add = (p: string) => n.set(p, (n.get(p) ?? 0) + 1);
  for (const raw of body.events) {
    const e = obj(raw);
    if (!(EVENT_NAMES as readonly unknown[]).includes(e.name)) continue;
    add(`ev.${e.name}`);
    add(`evp.${platform}.${e.name}`);
    const age = e.name === 'open' ? int(e.age, 'age', { optional: true, min: 0, max: 400 }) : undefined;
    if (age !== undefined && AGES.has(age)) add(`age.d${age}`);
  }
  return n;
}
/**
 * Firestore writes the two public endpoints may cost per UTC day, over all networks (free quota: 20,000 for the whole app).
 * funnel/{day}.n counts them; the commit reply returns the new value, so checking costs nothing. A full day is remembered per isolate.
 */
export const PUBLIC_WRITES_MAX = 6000;
let fullDay = '';
async function commitPublic(fs: Firestore, day: string, transforms: FieldTransform[], other: Write[] = []): Promise<void> {
  if (fullDay === day) throw new ApiError(429, 'RATE_LIMITED', 'Daily limit reached');
  const r = await fs.commit([...other, fs.set(`funnel/${day}`, { updatedAt: Ts.now() }, { transforms: [...transforms, inc('n', other.length + 1)] })]);
  if (Number(r?.writeResults?.at(-1)?.transformResults?.at(-1)?.integerValue ?? 0) >= PUBLIC_WRITES_MAX) fullDay = day;
}
export async function countEvents(fs: Firestore, day: string, n: Map<string, number>): Promise<void> {
  if (n.size) await commitPublic(fs, day, [...n].map(([p, by]) => inc(p, by)));
}

/** Removes anything that could identify a person or grant access: e-mails, URL queries, IPs, phone numbers, uids, tokens, keys. */
export function maskPii(s: string): string {
  return s
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[^\s@"'<>(),;:=]+@[^\s@"'<>(),;:=]+\.[^\s@"'<>(),;:=]+/g, '[email]')
    .replace(/Expo(?:nent)?PushToken\[[^\]]*\]/g, '[token]')
    .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"')]*/g, '$1')
    .replace(/\b(Bearer)\s+\S+/gi, '$1 [token]')
    .replace(/\beyJ[\w-]+(?:\.[\w-]+)*/g, '[token]')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '[ip]')
    .replace(/\+?\d[\d ()-]{8,}\d/g, '[number]')
    // ids and keys: long runs with a digit, or exactly the 28 mixed-case characters of a Firebase uid
    .replace(/[A-Za-z0-9_-]{20,}/g, (m) => (/\d/.test(m) || (m.length === 28 && /[a-z]/.test(m) && /[A-Z]/.test(m) && !/[_-]/.test(m)) ? '[id]' : m));
}

export interface ClientError { platform: string; version: string; message: string; stack: string; screen: string; fatal: boolean }
const text = (v: unknown, name: string, max: number) => {
  if (v !== undefined && v !== null && typeof v !== 'string') throw bad('INVALID_' + name.toUpperCase(), `${name} must be a string`);
  return maskPii([...(v ?? '')].slice(0, max).join('')).slice(0, max).trim();
};
export function parseClientError(b: Record<string, unknown>): ClientError {
  const message = text(b.message, 'message', 300);
  if (!message) throw bad('INVALID_MESSAGE', 'message is required');
  return {
    platform: oneOf(b.platform, PLATFORMS, 'platform')!, version: text(b.version, 'version', 30), message,
    stack: text(b.stack, 'stack', 2000), screen: text(b.screen, 'screen', 60), fatal: b.fatal === true,
  };
}
export async function sha256Hex(s: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function saveClientError(fs: Firestore, day: string, e: ClientError): Promise<void> {
  // Hermes/JSC stacks start with the message itself: the first frame is the first line that is not the message.
  const frame = e.stack.split('\n').map((l) => l.trim()).find((l) => l && !l.includes(e.message.split('\n')[0])) ?? '';
  const path = `clientErrors/${await sha256Hex(`${e.version}|${e.message}|${frame}`)}`;
  const seen = () => commitPublic(fs, day, [], [fs.set(path, { lastAt: Ts.now(), ...(e.fatal ? { fatal: true } : {}) }, { precondition: { exists: true }, transforms: [inc('count')] })]);
  const conflict = (x: unknown) => x instanceof ApiError && (x.status === 404 || x.status === 409);
  try { await seen(); } catch (x) {
    if (!conflict(x)) throw x;
    try { await commitPublic(fs, day, [], [fs.create(path, { ...e, count: 1, firstAt: Ts.now(), lastAt: Ts.now() })]); } catch (y) {
      if (!conflict(y)) throw y;
      await seen(); // created by a parallel report
    }
  }
}

/** Daily cleanup: error groups not seen for 90 days, guest IP counters of the day before yesterday and older. */
export async function purgeOldRecords(fs: Firestore, at: Date): Promise<void> {
  const [errors, ips] = await Promise.all([
    fs.query({ collection: 'clientErrors', where: [['lastAt', 'LESS_THAN', new Date(at.getTime() - 90 * 86400_000)]], select: [], limit: 2000 }),
    fs.query({ collection: 'guestIps', where: [['__name__', 'LESS_THAN', `guestIps/${addDays(dayId(at), -1)}`]], select: [], limit: 4000 }),
  ]);
  for (const part of chunk([...errors, ...ips], 400)) await fs.commit(part.map((d) => fs.del(d.path)));
}
