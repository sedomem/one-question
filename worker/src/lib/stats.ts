// Raw counters live in statsRaw/{day} (never readable by clients); stats/{day} is the published privacy-filtered copy.
// All increments go to raw, followed by publishStats(). Released apps keep reading the published copy.
import type { Env } from '../env';
import { inc, splitPath, type Firestore, type Write } from './firestore';
import { answerStatPaths } from './geo';
import { Ts } from './fsvalue';
import { ApiError, addDays, chunk, dayId, isDayId, privacyStats, type AnswerDims } from './util';

type Data = Record<string, any>;
const MAPS = ['byOption', 'byCountry', 'byCity', 'byGender', 'byAge'] as const;
const counters = (d: Data): Data => ({ total: d.total ?? 0, ...Object.fromEntries(MAPS.map((k) => [k, d[k] ?? {}])) });
/** What may leave the server: counters only, small city/gender/age buckets removed. */
export const publicStats = (raw: Data): Data => privacyStats(counters(raw));

const isConflict = (e: unknown) => e instanceof ApiError && e.status === 409;
const rawPath = (day: string) => `statsRaw/${day}`;
const pubPath = (day: string) => `stats/${day}`;
/** Days whose raw doc is known to exist (raw docs are never deleted). */
const known = new WeakMap<Firestore, Set<string>>();
const knownOf = (fs: Firestore) => { let s = known.get(fs); if (!s) known.set(fs, (s = new Set())); return s; };

/**
 * Makes sure statsRaw/{day} exists, copying the pre-2.3 counters from stats/{day} once. Must run before any increment.
 * `seed` = total at copy time, so publishStats can notice a previous Worker version still counting into stats/{day}.
 */
export async function ensureRaw(fs: Firestore, days: string | string[], create = true): Promise<void> {
  const seen = knownOf(fs);
  const want = [...new Set([days].flat())].filter((d) => !seen.has(d));
  if (!want.length) return;
  const docs = await fs.getMany(want.flatMap((d) => [rawPath(d), pubPath(d)]));
  const writes: [string, Write][] = [];
  for (const d of want) {
    const pub = docs.get(pubPath(d));
    if (docs.has(rawPath(d))) seen.add(d);
    else if (pub?.data.pub !== undefined) { await rebuildRaw(fs, d); seen.add(d); } // the published copy is incomplete: never a source
    else if (pub || create) writes.push([d, fs.create(rawPath(d), { ...counters(pub?.data ?? {}), seed: pub?.data.total ?? 0, updatedAt: Ts.now() })]);
  }
  for (const part of chunk(writes, 400)) {
    try { await fs.commit(part.map(([, w]) => w)); } catch (e) {
      if (!isConflict(e)) throw e;
      // someone else created one of them: create the rest one by one
      for (const [, w] of part) await fs.commit([w]).catch((x) => { if (!isConflict(x)) throw x; });
    }
    for (const [d] of part) seen.add(d);
  }
}

/** Raw counters of the given days; falls back to the old public doc for days that were not migrated yet. */
export async function readRawMany(fs: Firestore, days: string[]): Promise<Map<string, Data>> {
  const raw = await fs.getMany(days.map(rawPath));
  const missing = days.filter((d) => !raw.has(rawPath(d)));
  const old = missing.length ? await fs.getMany(missing.map(pubPath)) : new Map();
  const out = new Map<string, Data>();
  for (const d of days) { const x = raw.get(rawPath(d)) ?? old.get(pubPath(d)); if (x) out.set(d, x.data); }
  return out;
}
export const readRaw = async (fs: Firestore, day: string): Promise<Data | null> => (await readRawMany(fs, [day])).get(day) ?? null;

/** Net counter changes per field path; opposite changes cancel out. */
export class StatsDelta {
  private m = new Map<string, number>();
  add(a: AnswerDims, countrySource: unknown, sign: 1 | -1): this {
    for (const p of answerStatPaths(a, countrySource)) this.m.set(p, (this.m.get(p) ?? 0) + sign);
    return this;
  }
  /** Requires ensureRaw(day) first: the precondition refuses to start a new raw doc from a partial count. */
  write(fs: Firestore, day: string): Write[] {
    const t = [...this.m].filter(([, n]) => n).map(([p, n]) => inc(p, n));
    return t.length ? [fs.set(rawPath(day), { updatedAt: Ts.now() }, { transforms: t, precondition: { exists: true } })] : [];
  }
}
export const answerStatsWrite = (fs: Firestore, day: string, a: AnswerDims, sign: 1 | -1, countrySource?: unknown): Write[] =>
  new StatsDelta().add(a, countrySource, sign).write(fs, day);

/** Recounts one day from its answers. An answer arriving meanwhile changes raw, so the precondition fails and we try again. */
export async function rebuildRaw(fs: Firestore, day: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    const raw = await fs.get(rawPath(day));
    const answers = await fs.queryAll({ collection: 'answers', where: [['questionId', 'EQUAL', day]], select: ['optionId', 'country', 'city', 'gender', 'ageGroup', 'countrySource'] });
    const n: Data = counters({});
    for (const { data: a } of answers) {
      for (const p of answerStatPaths(a as AnswerDims, a.countrySource)) {
        const segs = splitPath(p);
        let cur = n;
        for (const s of segs.slice(0, -1)) cur = cur[s] ??= {};
        const k = segs[segs.length - 1];
        cur[k] = (cur[k] ?? 0) + 1;
      }
    }
    const data = { ...n, updatedAt: Ts.now() };
    try {
      await fs.commit([raw ? fs.set(rawPath(day), data, { merge: false, precondition: { updateTime: raw.updateTime! } }) : fs.create(rawPath(day), data)]);
      return;
    } catch (e) { if (!isConflict(e) || attempt >= 3) throw e; }
  }
}

/** Order-independent comparison (Firestore does not keep map key order). */
const canon = (v: any): string => (v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${k}:${canon(v[k])}`).join()}}` : String(v));

/**
 * Publishes raw → stats for the given days and returns the raw counters. Safe to run concurrently: raw and stats come from one
 * batchGet and the write requires the stats doc to be unchanged, so an older raw can never overwrite a newer one.
 * `pub` = total at publish time. If stats.total moved without us, a previous Worker version counted there: the day is recounted.
 * Throws 409 when it keeps losing the race; the cron then publishes again.
 */
export async function publishStats(fs: Firestore, days: string | string[]): Promise<Map<string, Data>> {
  const list = [...new Set([days].flat())];
  const out = new Map<string, Data>();
  if (!list.length) return out;
  await ensureRaw(fs, list, false);
  for (const part of chunk(list, 50)) for (const [d, x] of await publishPart(fs, part)) out.set(d, x);
  return out;
}
async function publishPart(fs: Firestore, days: string[]): Promise<Map<string, Data>> {
  const recounted = new Map<string, string | undefined>(); // day → updateTime of the stats doc already accounted for
  for (let attempt = 0; ; attempt++) {
    const docs = await fs.getMany(days.flatMap((d) => [pubPath(d), rawPath(d)]));
    const out = new Map<string, Data>();
    const writes: Write[] = [];
    let again = false;
    for (const d of days) {
      const raw = docs.get(rawPath(d)), pub = docs.get(pubPath(d));
      if (!raw) continue;
      const expected = pub?.data.pub ?? raw.data.seed;
      if (pub && expected !== undefined && (pub.data.total ?? 0) !== expected && recounted.get(d) !== pub.updateTime) {
        console.warn('stats: recounting', d);
        await rebuildRaw(fs, d);
        recounted.set(d, pub.updateTime);
        again = true;
        continue;
      }
      out.set(d, raw.data);
      const next = { ...publicStats(raw.data), pub: raw.data.total ?? 0 };
      if (pub && pub.data.pub === next.pub && canon(counters(pub.data)) === canon(counters(next))) continue;
      const data = { ...next, updatedAt: Ts.now() };
      writes.push(pub ? fs.set(pubPath(d), data, { merge: false, precondition: { updateTime: pub.updateTime! } }) : fs.create(pubPath(d), data));
    }
    if (again && attempt < 5) continue;
    try {
      await fs.commit(writes);
      return out;
    } catch (e) {
      if (!isConflict(e)) throw e;
      if (days.length > 1) { // one busy day must not hold back the others
        const mid = days.length >> 1;
        const halves = await Promise.allSettled([publishPart(fs, days.slice(0, mid)), publishPart(fs, days.slice(mid))]);
        return new Map(halves.flatMap((x) => { if (x.status === 'rejected') throw x.reason; return [...x.value]; }));
      }
      if (attempt >= 5) throw e;
      await new Promise((r) => setTimeout(r, Math.random() * 40 * (attempt + 1)));
    }
  }
}

/** One-time copy of the whole history (KV marker). Runs before every cron job that reads raw. */
const MARKER = 'stats:raw:v1';
const done = new WeakSet<Firestore>();
export async function backfillRaw(env: Env, fs: Firestore): Promise<void> {
  if (done.has(fs)) return;
  if (!(await env.OQ_KV.get(MARKER))) {
    const days = (await fs.queryAll({ collection: 'stats', select: [] })).map((d) => d.id).filter(isDayId);
    await publishStats(fs, days);
    await env.OQ_KV.put(MARKER, new Date().toISOString());
  }
  done.add(fs);
}
/** Repairs any published copy that fell behind (a request died between counting and publishing). Writes only what differs. */
export const republishRecent = (fs: Firestore, at: Date, days: number) =>
  publishStats(fs, Array.from({ length: days }, (_, i) => addDays(dayId(at), -i)));
