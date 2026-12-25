// Guest (Firebase anonymous) accounts: allowed routes, IP limit, merge into an existing account, clean-up.
// Guest answers (status 'guest', no nickname) count in statistics but are never published, not even after sign-up.
import type { Env } from '../env';
import { answerId, now } from './domain';
import { sha256Hex } from './events';
import { inc, type Doc, type Firestore, type Write } from './firestore';
import { Ts } from './fsvalue';
import { serviceAccount } from './google';
import { publishStats, ensureRaw, StatsDelta } from './stats';
import { ApiError, ageGroup, chunk, computeStreak, type AnswerDims } from './util';

export const GUEST_IP_LIMIT = 50; // mobile carriers put many people behind one address
/** Everything an anonymous session may call under /v1; all other authenticated routes need a member account. */
export const guestMayCall = (method: string, path: string): boolean =>
  /^\/v1\/(?:me|stats|discover|account|push\/register|location\/manual|compare(?:\/.*)?|friend\/.*)$/.test(path)
  || (method === 'POST' && path === '/v1/answers');

/**
 * Fields of a new guest's user doc. `guestAt`/`guestActiveAt` exist only while the account is a guest, so counting new guests and
 * finding inactive ones needs no composite index.
 */
export const newGuest = () => ({
  guest: true, streak: 0, bestStreak: 0, lastAnswerDate: null, freezes: 0, suggestCredits: 0, totalLikesReceived: 0,
  createdAt: now(), guestAt: now(), guestActiveAt: now(),
});

/** One IPv6 customer owns a whole /64, so only the first four groups count. */
export function ipBucket(ip: string): string {
  if (!ip.includes(':') || ip.includes('.')) return ip.replace(/^.*:/, '');
  const [head, tail] = ip.toLowerCase().split('::');
  const h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  const full = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return full.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}
/** Key of today's counter for this network. The raw IP is never stored; the salt comes from a server secret. */
export async function guestIpPath(env: Env, day: string, ip: string): Promise<string> {
  const salt = await sha256Hex(`guest-ip|${serviceAccount(env).private_key}`);
  return `guestIps/${day}_${await sha256Hex(`${day}|${ipBucket(ip)}|${salt}`)}`;
}
/** Counts one guest answer in the same commit as the answer itself; parallel requests cannot slip past the limit. */
export function guestIpWrite(fs: Firestore, path: string, cur: Doc | null, day: string): Write {
  const count = Number(cur?.data.count ?? 0);
  if (count >= GUEST_IP_LIMIT) throw new ApiError(429, 'GUEST_LIMIT', 'Too many guest answers from this network today');
  return cur ? fs.set(path, { count: count + 1 }, { precondition: { updateTime: cur.updateTime! } }) : fs.create(path, { count: 1, day });
}

const dims = (a: Record<string, any>): AnswerDims => ({ optionId: a.optionId, country: a.country, city: a.city, gender: a.gender, ageGroup: a.ageGroup });
const answersOf = (fs: Firestore, uid: string) => fs.queryAll({ collection: 'answers', where: [['uid', 'EQUAL', uid]] });

/**
 * Moves a guest's answers to `uid`. Each batch is one commit (answer, counters, streak together), so a retry only sees what is left.
 * They stay unpublished (status 'guest', no nickname).
 * Days the member already answered are dropped. A banned guest brings nothing along.
 */
export async function mergeGuestAnswers(fs: Firestore, guestUid: string, uid: string, today: string): Promise<{ moved: number; dropped: number }> {
  let moved = 0, dropped = 0;
  const days = new Set<string>();
  for (let conflicts = 0; ;) {
    const [guest, rest] = await Promise.all([fs.get(`users/${guestUid}`), answersOf(fs, guestUid)]);
    if (!rest.length) break;
    const batch = rest.slice(0, 80); // ≤ 3 writes per answer
    const qids = batch.map((a) => a.data.questionId as string);
    await ensureRaw(fs, qids);
    const [member, mine] = await Promise.all([fs.get(`users/${uid}`), fs.getMany(qids.map((q) => `answers/${answerId(q, uid)}`))]);
    const m = memberOrThrow(member);
    const writes: Write[] = [];
    let n = 0;
    let user: Record<string, unknown> = {};
    for (const { path, data: a } of batch) {
      const qid = a.questionId as string, target = `answers/${answerId(qid, uid)}`;
      const delta = new StatsDelta().add(dims(a), a.countrySource, -1);
      writes.push(fs.del(path, { exists: true }));
      if (!mine.has(target) && !guest?.data.banned) {
        const { countrySource: guestSource, ...rest } = a;
        const [country, city, source] = m.country ? [m.country, m.city ?? null, m.countrySource] : [a.country, a.city ?? null, guestSource];
        const next = {
          ...rest, uid, lang: m.lang ?? a.lang,
          country, city, gender: m.gender ?? null, ageGroup: ageGroup(m.birthYear) ?? null, createdAt: a.createdAt ? new Ts(a.createdAt) : now(),
          ...(source ? { countrySource: source } : {}),
        };
        delta.add(dims(next), source, 1);
        writes.push(fs.create(target, next));
        n++;
        if (qid === today) {
          const s = computeStreak({ streak: m.streak ?? 0, bestStreak: m.bestStreak ?? 0, lastAnswerDate: m.lastAnswerDate, freezes: m.freezes ?? 0 }, today);
          user = { streak: s.streak, bestStreak: s.bestStreak, lastAnswerDate: s.lastAnswerDate, freezes: s.freezes };
        }
      }
      writes.push(...delta.write(fs, qid));
    }
    if (n) writes.push(fs.set(`users/${uid}`, { ...user, updatedAt: now() }, { precondition: { updateTime: member!.updateTime! }, transforms: [inc('totalAnswers', n)] }));
    try {
      await fs.commit(writes);
      moved += n; dropped += batch.length - n;
      qids.forEach((q) => days.add(q));
    } catch (e) {
      if (!(e instanceof ApiError && (e.status === 409 || e.status === 404)) || ++conflicts >= 4) throw e;
    }
  }
  // Counting is already done; a failed publish is repaired by the cron.
  await publishStats(fs, [...days]).catch((e) => console.error('publish after merge failed', (e as Error).message));
  return { moved, dropped };
}
/** Account that may receive a guest's data. */
export function memberOrThrow(u: Doc | null): Record<string, any> {
  if (u?.data.banned) throw new ApiError(403, 'BANNED', 'Account is banned');
  if (!u?.data.nickname) throw new ApiError(409, 'PROFILE_REQUIRED', 'Complete your profile first');
  return u.data;
}

/** Writes that take a user's name off the questions they suggested (account deleted or banned). */
export async function clearSuggestedBy(fs: Firestore, uid: string): Promise<Write[]> {
  const mine = await fs.queryAll({ collection: 'suggestions', where: [['uid', 'EQUAL', uid]], select: [] });
  const out: Write[] = [];
  // by suggestionId, not by date: the rollover may have moved the question to another day
  for (const ids of chunk(mine.map((s) => s.id), 30))
    for (const q of await fs.query({ collection: 'questions', where: [['suggestionId', 'IN', ids]], select: ['suggestedBy'] }))
      if (q.data.suggestedBy) out.push(fs.set(q.path, { suggestedBy: null, updatedAt: now() }, { precondition: { exists: true } }));
  return out;
}

const INACTIVE_MS = 365 * 86400_000;
/** Guests without an answer or an app visit for 12 months. Few per run (each deletion costs several requests); the next run continues. */
export async function purgeInactiveGuests(fs: Firestore, at: Date, remove: (uid: string) => Promise<void>, limit = 2): Promise<void> {
  const cutoff = at.getTime() - INACTIVE_MS;
  const old = await fs.query({ collection: 'users', where: [['guestActiveAt', 'LESS_THAN', new Date(cutoff)]], orderBy: [['guestActiveAt', 'ASCENDING']], limit });
  if (!old.length) return;
  const tokens = await fs.getMany(old.map((u) => `pushTokens/${u.id}`));
  for (const u of old) {
    const t = tokens.get(`pushTokens/${u.id}`)?.data;
    const seen = Math.max(0, ...[t?.lastSeenAt, t?.updatedAt].map((x) => Date.parse(String(x ?? '')) || 0));
    if (u.data.nickname || u.data.guest !== true) await fs.commit([fs.patch(u.path, { guestAt: undefined, guestActiveAt: undefined }, { precondition: { exists: true } })]);
    // still opening the app: remember that, so this account does not block the queue
    else if (seen >= cutoff) await fs.commit([fs.set(u.path, { guestActiveAt: new Date(seen) }, { precondition: { exists: true } })]);
    else await remove(u.id);
  }
}
