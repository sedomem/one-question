import type { Env } from './env';
import { fsOf, now } from './lib/domain';
import { inc, type Doc, type Write } from './lib/firestore';
import { sendPush, type PushMsg } from './lib/push';
import { ApiError, addDays, chunk, dayId, liveStreak, localTime, PRIVACY_MIN } from './lib/util';
import { Ts } from './lib/fsvalue';
import { resultTeaser } from './lib/teaser';
import { backfillRaw, readRaw, republishRecent } from './lib/stats';
import { purgeOldRecords } from './lib/events';
import { purgeExpiredFriendLinks } from './lib/friend';
import { purgeInactiveGuests } from './lib/guest';
import { daysAnswered, digestText, isDormant, isoWeekKey, isSunday, lastWeekDays, monthlyCounts, monthlyTop } from './lib/digest';

export async function scheduled(cron: string, env: Env, at: Date = new Date()) {
  const jobs: [string, () => Promise<unknown>][] = [];
  if (cron === '*/15 * * * *') jobs.push(['rollover', () => rollover(env, at)], ['stats', () => syncStats(env, at, 2)], ['notifications', () => dueNotifications(env, at)], ['dailyPush', () => dailyPush(env, at)]);  // weekly digest disabled for now (owner decision); function kept for later
  else if (cron === '0 * * * *') jobs.push(['leaderboards', () => leaderboards(env, at)], ['inactiveGuests', () => inactiveGuests(env, at)]);
  else if (cron === '5 0 * * *') jobs.push(['stats', () => syncStats(env, at, 35)], ['metrics', () => dailyMetrics(env, at)], ['cleanup', () => cleanup(env, at)]);
  else console.warn('unknown cron', cron);
  for (const [name, fn] of jobs) {
    try { await fn(); } catch (e) { console.error(`cron ${name} failed`, (e as Error).stack || e); }
  }
}

/** Published stats catch up with the raw counters; the first run also copies the history. */
async function syncStats(env: Env, at: Date, days: number) {
  const fs = fsOf(env);
  await backfillRaw(env, fs);
  await republishRecent(fs, at, days);
}
async function cleanup(env: Env, at: Date) {
  const fs = fsOf(env);
  const res = await Promise.allSettled([purgeOldRecords(fs, at), purgeExpiredFriendLinks(fs, at)]);
  for (const x of res) if (x.status === 'rejected') throw x.reason;
}
async function inactiveGuests(env: Env, at: Date) {
  const { deleteAccount } = await import('./routes/app');
  await purgeInactiveGuests(fsOf(env), at, (uid) => deleteAccount(env, uid));
}

// ---------- (a) rollover: idempotent, runs every tick ----------
export async function rollover(env: Env, at: Date) {
  const fs = fsOf(env);
  const today = dayId(at), yest = addDays(today, -1);
  const [q, y] = await Promise.all([fs.get(`questions/${today}`), fs.get(`questions/${yest}`)]);
  const writes: Write[] = [];
  if (y && y.data.status === 'live') writes.push(fs.set(y.path, { status: 'archived', updatedAt: now() }));
  if (q) {
    if (q.data.status === 'scheduled') writes.push(fs.set(q.path, { status: 'live', updatedAt: now() }));
  } else {
    const next = await fs.query({ collection: 'questions', where: [['status', 'EQUAL', 'scheduled']], limit: 50 });
    const cand = next.filter((d) => d.id > today).sort((a, b) => (a.id < b.id ? -1 : 1))[0];
    if (cand) {
      const { createdAt, updatedAt, ...rest } = cand.data;
      writes.push(fs.create(`questions/${today}`, { ...rest, status: 'live', promotedFrom: cand.id, createdAt: now(), updatedAt: now() }), fs.del(cand.path));
    } else {
      const m = await fs.get(`metrics/${today}`);
      if (!m?.data.alert) writes.push(fs.set(`metrics/${today}`, { alert: 'NO_QUESTION', alertAt: now() }));
      console.error('ROLLOVER: no question for', today);
    }
  }
  if (writes.length) await fs.commit(writes);
}

// ---------- (b) scheduled notifications ----------
interface Notif { title: { tr: string; en: string }; body: { tr: string; en: string }; target: 'all' | 'tr' | 'en' }
export async function dueNotifications(env: Env, at: Date) {
  const fs = fsOf(env);
  const due = (await fs.query<any>({ collection: 'notifications', where: [['status', 'EQUAL', 'scheduled']], limit: 50 }))
    .filter((d) => new Date(d.data.scheduledAt).getTime() <= at.getTime());
  for (const d of due) {
    try {
      await sendNotification(env, d.id, d.data, d.updateTime);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) continue; // claimed by a concurrent tick
      throw e;
    }
  }
}
/** `claimFrom` = updateTime of the doc read with status 'scheduled': the claim only succeeds if it is unchanged (no double send). */
export async function sendNotification(env: Env, id: string, n: Notif, claimFrom?: string) {
  const fs = fsOf(env);
  if (claimFrom) await fs.commit([fs.set(`notifications/${id}`, { status: 'sending' }, { precondition: { updateTime: claimFrom } })]);
  else await fs.commit([fs.set(`notifications/${id}`, { status: 'sending' })]); // admin "send now": created as 'sending'
  try {
    const tokens = await fs.queryAll<any>({ collection: 'pushTokens' });
    const msgs: PushMsg[] = tokens
      .filter((t) => n.target === 'all' || t.data.lang === n.target)
      .map((t) => {
        const lang = t.data.lang === 'en' ? 'en' : 'tr';
        return { uid: t.id, to: t.data.token, title: n.title[lang], body: n.body[lang], data: { type: 'broadcast', id } };
      });
    const sent = await sendPush(env, fs, msgs);
    await fs.commit([fs.set(`notifications/${id}`, { status: 'sent', sentAt: now(), sentCount: sent })]);
  } catch (e) {
    await fs.commit([fs.set(`notifications/${id}`, { status: 'failed', error: String((e as Error).message).slice(0, 200) })]);
    throw e;
  }
}

// ---------- (c) daily question push: 10:00 (or the user's notifHour) + 20:00 reminder, local time ----------
const REMIND_HOUR = 20;
const localDate = (tz: string | undefined, at: Date) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC' }).format(at); } catch { return dayId(at); }
};
export async function dailyPush(env: Env, at: Date) {
  const fs = fsOf(env);
  const today = dayId(at);
  const q = await fs.get(`questions/${today}`);
  if (!q || q.data.status !== 'live') return;
  const tokens = await fs.queryAll<any>({ collection: 'pushTokens' });
  const dayStart = Date.parse(`${today}T00:00:00Z`);
  // One Intl formatter costs ~0.1 ms: with a hundred tokens a call per token alone would use up the 10 ms CPU limit of a cron run.
  const clocks = new Map<string, { hour: number; minute: number; date: string }>();
  const clock = (tz: string | undefined) => {
    const k = tz || 'UTC';
    let c = clocks.get(k);
    if (!c) clocks.set(k, (c = { ...localTime(tz, at), date: localDate(tz, at) }));
    return c;
  };
  const slotOf = (t: Doc<any>): 1 | 2 | 0 => {
    const { hour, minute, date } = clock(t.data.tz);
    if (minute >= 15) return 0;
    const first = t.data.notifHour ?? 10;
    if (hour === first) return 1;
    // reminder only if the user's local date is still this question's day
    if (hour === REMIND_HOUR && first < REMIND_HOUR - 1 && date === today) return 2;
    return 0;
  };
  const due = tokens.map((t) => ({ t, slot: slotOf(t) })).filter((x) => x.slot);
  if (!due.length) return;
  const answered = await fs.getMany(due.map((x) => `answers/${today}_${x.t.id}`));
  const sent = { 1: 0, 2: 0 };
  // evening reminder hooks on yesterday's world result (curiosity), falling back to the question text
  const yest = addDays(today, -1);
  const [yq, ys] = due.some((x) => x.slot === 2) ? await Promise.all([fs.get(`questions/${yest}`), readRaw(fs, yest)]) : [null, null];
  // whoever has a live streak of 2+ days hears about that instead
  const users = await fs.getMany<any>(due.filter((x) => x.slot === 2 && !answered.has(`answers/${today}_${x.t.id}`)).map((x) => `users/${x.t.id}`));
  for (const slot of [1, 2] as const) {
    const msgs: PushMsg[] = due
      .filter((x) => x.slot === slot && !answered.has(`answers/${today}_${x.t.id}`))
      // reminder: skip anyone who opened the app since the question went live
      .filter((x) => slot === 1 || !(Date.parse(String(x.t.data.lastSeenAt ?? '')) >= dayStart))
      .map(({ t }) => {
        const en = t.data.lang === 'en';
        const u = slot === 2 ? users.get(`users/${t.id}`)?.data : undefined;
        const n = u ? liveStreak(u, today) : 0;
        // "ends tonight" only when no freeze could save it
        const streakTitle = (u?.freezes ?? 0) > 0
          ? (en ? `🔥 Your ${n}-day streak is waiting for you` : `🔥 ${n} günlük serin seni bekliyor`)
          : (en ? `🔥 Your ${n}-day streak ends tonight` : `🔥 ${n} günlük serin bu gece bitiyor`);
        const reminder = n >= 2 ? streakTitle : en ? 'Don\'t miss today\'s question 🌍' : 'Günün sorusunu kaçırma 🌍';
        return {
          uid: t.id, to: t.data.token,
          title: slot === 1 ? (en ? 'Today\'s question is here 🌍' : 'Günün Sorusu Hazır 🌍') : reminder,
          body: (slot === 2 && resultTeaser(yq?.data, ys ?? undefined, en ? 'en' : 'tr')) || (en ? q.data.text?.en : q.data.text?.tr) || '',
          data: { type: 'daily', questionId: today, slot },
        };
      });
    if (msgs.length) sent[slot] = await sendPush(env, fs, msgs);
  }
  if (sent[1] || sent[2]) {
    await fs.commit([fs.set(`pushStats/${today}`, { day: today, updatedAt: now() }, { transforms: [inc('slot1', sent[1]), inc('slot2', sent[2])] })]);
  }
}

// ---------- weekly digest: Sunday 19:00 local ----------
export async function weeklyDigest(env: Env, at: Date) {
  const fs = fsOf(env);
  const tokens = await fs.queryAll<any>({ collection: 'pushTokens' });
  const due = tokens.flatMap((t) => {
    const { hour, minute } = localTime(t.data.tz, at);
    if (hour !== 19 || minute >= 15 || !t.data.token) return [];
    const day = localDate(t.data.tz, at);
    const week = isoWeekKey(day);
    return isSunday(day) && t.data.weeklySent !== week ? [{ t, day, week }] : [];
  });
  if (!due.length) return;
  const today = dayId(at);
  const msgs: PushMsg[] = [], marks: Write[] = [];
  for (const batch of chunk(due, 100)) {
    const paths = batch.flatMap((x) => [`users/${x.t.id}`, ...lastWeekDays(x.day).map((d) => `answers/${d}_${x.t.id}`)]);
    const docs = await fs.getMany<any>(paths);
    for (const { t, day, week } of batch) {
      const u = docs.get(`users/${t.id}`)?.data;
      if (u?.banned) continue;
      const answered = daysAnswered(lastWeekDays(day).filter((d) => docs.has(`answers/${d}_${t.id}`)), day);
      if (answered === 0 || isDormant(answered, t.data.lastSeenAt, at)) continue;
      const { title, body } = digestText(t.data.lang, answered, u ? liveStreak(u, today) : 0);
      msgs.push({ uid: t.id, to: t.data.token, title, body, data: { type: 'weekly' } });
      marks.push(fs.set(t.path, { weeklySent: week }, { precondition: { exists: true } }));
    }
  }
  if (!msgs.length) return;
  // mark first (docs were just read; precondition keeps tokens deleted meanwhile from being resurrected), then send: never double-sends
  await fs.commitChunked(marks).catch((e) => console.error('weeklySent mark failed', (e as Error).message));
  await sendPush(env, fs, msgs);
}

// ---------- monthly consistency board (called from leaderboards) ----------
export async function monthlyBoard(env: Env, at: Date) {
  const fs = fsOf(env);
  const month = dayId(at).slice(0, 7);
  // answer ids are `${day}_${uid}`: a __name__ range needs no composite index (queryAll already orders by __name__)
  const answers = await fs.queryAll<any>({
    collection: 'answers', select: ['uid'],
    where: [['__name__', 'GREATER_THAN_OR_EQUAL', `answers/${month}-01`], ['__name__', 'LESS_THAN', `answers/${month}-32`]],
  });
  const ranked = monthlyCounts(answers.map((a) => ({ id: a.id, uid: a.data.uid })));
  // guests rank too but cannot be shown (no nickname): look further down until the board is full
  const byUid = new Map<string, any>();
  let top: ReturnType<typeof monthlyTop> = [];
  for (let i = 0; i < Math.min(ranked.length, 600) && top.length < 20; i += 60) {
    const users = await fs.getMany<any>(ranked.slice(i, i + 60).map((r) => `users/${r.uid}`));
    for (const [p, d] of users) byUid.set(p.slice(6), d.data);
    top = monthlyTop(ranked, byUid, 20);
  }
  await fs.commit([fs.set('leaderboards/monthly', { month, top, updatedAt: now() }, { merge: false })]);
}

// ---------- leaderboards (hourly) ----------
export async function leaderboards(env: Env, at: Date) {
  const fs = fsOf(env);
  const today = dayId(at);
  await backfillRaw(env, fs);
  const ok = (d: Doc<any>) => d.data.nickname && !d.data.banned;
  // Guests have no nickname but do have counters: read further when they crowd out the members.
  const topUsers = async (field: string, limit: number) => {
    const q = (n: number) => fs.query<any>({ collection: 'users', orderBy: [[field, 'DESCENDING']], limit: n });
    const docs = await q(limit);
    return docs.length === limit && docs.filter(ok).length < limit / 2 ? q(limit * 5) : docs;
  };
  const [byAnswers, byStreak, likedAll, likedToday, statsDocs, firstToday] = await Promise.all([
    topUsers('totalAnswers', 40),
    topUsers('streak', 100),
    fs.query<any>({ collection: 'answers', where: [['status', 'EQUAL', 'visible']], orderBy: [['likes', 'DESCENDING']], limit: 20 }),
    fs.query<any>({ collection: 'answers', where: [['questionId', 'EQUAL', today], ['status', 'EQUAL', 'visible']], orderBy: [['likes', 'DESCENDING']], limit: 20 }),
    fs.query<any>({ collection: 'statsRaw', where: [['__name__', 'GREATER_THAN_OR_EQUAL', `statsRaw/${addDays(today, -29)}`]], orderBy: [['__name__', 'ASCENDING']] }),
    fs.query<any>({ collection: 'answers', where: [['questionId', 'EQUAL', today], ['status', 'EQUAL', 'visible']], orderBy: [['createdAt', 'ASCENDING']], limit: 20 }).catch(() => []),
  ]);
  const topAnswerers = byAnswers.filter(ok).slice(0, 20).map((d) => ({ uid: d.id, nickname: d.data.nickname, country: d.data.country ?? null, count: d.data.totalAnswers ?? 0 }));
  const topStreaks = byStreak.filter(ok)
    .map((d) => ({ uid: d.id, nickname: d.data.nickname, country: d.data.country ?? null, streak: liveStreak(d.data, today) }))
    .filter((x) => x.streak > 0).sort((a, b) => b.streak - a.streak).slice(0, 20);
  const liked = (l: Doc<any>[]) => l.filter((a) => (a.data.likes ?? 0) > 0).map((a) => ({
    answerId: a.id, questionId: a.data.questionId, nickname: a.data.nickname, country: a.data.country, comment: a.data.questionId === today ? null : a.data.comment ?? null, optionId: a.data.questionId === today ? null : a.data.optionId ?? null, likes: a.data.likes ?? 0,
  }));
  const geo = (docs: Doc<any>[]) => {
    const countries = new Map<string, number>(), cities = new Map<string, number>();
    for (const s of docs) {
      for (const [cc, v] of Object.entries<any>(s.data.byCountry ?? {})) countries.set(cc, (countries.get(cc) ?? 0) + (v.total ?? 0));
      for (const [k, v] of Object.entries<any>(s.data.byCity ?? {})) cities.set(k, (cities.get(k) ?? 0) + (v.total ?? 0));
    }
    return {
      topCountries: [...countries].map(([country, count]) => ({ country, count })).sort((a, b) => b.count - a.count).slice(0, 20),
      // privacy: city shown only when total ≥ 5
      topCities: [...cities].filter(([, n]) => n >= PRIVACY_MIN).map(([key, count]) => { const [country, ...c] = key.split('|'); return { key, country, city: c.join('|'), count }; })
        .sort((a, b) => b.count - a.count).slice(0, 20),
    };
  };
  // daily board = today's earliest answerers (kept separate from the all-time answer-count board)
  const todayAnswerers = firstToday.filter(ok).map((d, i) => ({ uid: d.data.uid, nickname: d.data.nickname, country: d.data.country ?? null, count: i + 1 }));
  const todayStats = statsDocs.filter((s) => s.id === today);
  await fs.commit([
    fs.set('leaderboards/current', { topAnswerers, topStreaks, topLiked: liked(likedAll), ...geo(statsDocs), updatedAt: now() }, { merge: false }),
    fs.set('leaderboards/today', { questionId: today, topAnswerers: todayAnswerers, topStreaks, topLiked: liked(likedToday), ...geo(todayStats), updatedAt: now() }, { merge: false }),
  ]);
  // reads every answer of the month: hourly it alone would use up the 50k free daily reads at about 2000 answers a month
  if (at.getUTCHours() % 6 === 0) await monthlyBoard(env, at).catch((e) => console.error('monthlyBoard failed', (e as Error).message));
}

// ---------- daily metrics + AI summary (00:05 UTC) ----------
export async function dailyMetrics(env: Env, at: Date) {
  const fs = fsOf(env);
  const day = addDays(dayId(at), -1);
  const from = new Ts(day + 'T00:00:00Z'), to = new Ts(dayId(at) + 'T00:00:00Z');
  const range = (collection: string, field = 'createdAt') => fs.count({ collection, where: [[field, 'GREATER_THAN_OR_EQUAL', from], [field, 'LESS_THAN', to]] });
  const [st, created, guests, likes, suggestions, funnel] = await Promise.all([
    readRaw(fs, day), range('users'), range('users', 'guestAt'), range('likes'), range('suggestions'), fs.get<any>(`funnel/${day}`),
  ]);
  const answers = st?.total ?? 0;
  const newUsers = Math.max(0, created - guests); // `guestAt` exists only while an account is a guest
  await fs.commit([fs.set(`metrics/${day}`, {
    dau: funnel?.data.ev?.open ?? answers, answers, newUsers, signups: newUsers, guests, countries: Object.keys(st?.byCountry ?? {}).length, likes, suggestions, updatedAt: now(),
  })]);
  const q = await fs.get(`questions/${day}`);
  if (q && !q.data.aiSummary && answers > 0 && (env.ANTHROPIC_API_KEY || env.GEMINI_API_KEY)) {
    const { summarize } = await import('./routes/admin');
    try { await summarize(env, day); } catch (e) { console.error('summary failed', (e as Error).message); }
  }
}
