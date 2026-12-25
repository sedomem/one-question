import { Hono, type Context } from 'hono';
import type { AppEnv } from '../env';
import { fsOf, requireAuth, now, todayId, answerId, profileRequired, publicUser, publicAnswer, pickLang, isAdmin, banKey } from '../lib/domain';
import { inc, type Doc, type Write } from '../lib/firestore';
import { moderate, translate } from '../lib/ai';
import { checkText } from '../lib/badwords';
import { deleteAuthUser, verifyIdToken } from '../lib/google';
import { revokeAppleToken } from '../lib/apple';
import { verifySsv } from '../lib/ssv';
import { buildDiscover } from '../lib/discover';
import { normalizeCountry } from '../lib/geo';
import { answerStatsWrite, ensureRaw, publicStats, publishStats, readRaw, readRawMany } from '../lib/stats';
import { countEvents, parseClientError, parseEvents, saveClientError, sha256Hex } from '../lib/events';
import { clearSuggestedBy, guestIpPath, guestIpWrite, guestMayCall, memberOrThrow, mergeGuestAnswers, newGuest } from '../lib/guest';
import { deleteFriendLinksOf, moveFriendLinks } from '../lib/friend';
import { publicLimited, type PublicPrefix } from '../lib/limit';
import { compareStats, popularCountries, COMPARE_TYPES, OPTION_IDS } from '../lib/compare';
import {
  ApiError, bad, str, oneOf, int, num, isDayId, computeStreak, ageGroup, validateProfile, sanitizeKey,
  checkId, UID_RE, DOC_ID_RE, ANSWER_ID_RE, LANGS, REPORT_REASONS, jsonBody, chunk, WRITE_BATCH, type AgeGroup, obj, publicQuote,
} from '../lib/util';

const app = new Hono<AppEnv>();

// ---------------- public ----------------
const todayCache = new Map<string, { exp: number; body: unknown }>();
app.get('/v1/today', async (c) => {
  const lang = c.req.query('lang') === 'en' ? 'en' : 'tr';
  const qid = todayId();
  const key = `${qid}:${lang}`;
  const hit = todayCache.get(key);
  c.header('cache-control', 'public, max-age=60');
  if (hit && hit.exp > Date.now()) return c.json(hit.body);
  const fs = fsOf(c.env);
  const [q, st, top] = await Promise.all([
    fs.get(`questions/${qid}`),
    readRaw(fs, qid),
    fs.query({ collection: 'answers', where: [['questionId', 'EQUAL', qid], ['status', 'EQUAL', 'visible']], orderBy: [['likes', 'DESCENDING']], limit: 3 }).catch(() => []),
  ]);
  const live = q && q.data.status === 'live';
  const question = live
    ? {
        id: q.id, ...stripQuestion(q.data),
        display: { text: pickLang(q.data.text, lang), quote: pickQuote(q.data.quote, lang), options: (q.data.options ?? []).map((o: any) => ({ id: o.id, text: pickLang(o, lang) })) },
      }
    : null;
  const out = {
    question,
    stats: { total: st?.total ?? 0, countries: Object.keys(st?.byCountry ?? {}).length },
    teaser: live ? top.map((a) => ({ nickname: a.data.nickname, country: a.data.country, likes: a.data.likes ?? 0 })) : [],
  };
  todayCache.set(key, { exp: Date.now() + 60_000, body: out });
  return c.json(out);
});
const pickQuote = (v: unknown, lang: string) => { const pq = publicQuote(v); return pq ? pickLang(pq, lang) : null; };
function stripQuestion(q: Record<string, any>) {
  const { suggestionId, quote, ...rest } = q;
  // Günün Sözü: only approved quotes are public; missing on old questions → field omitted.
  const pq = publicQuote(quote);
  return pq ? { ...rest, quote: pq } : rest;
}

app.get('/v1/config', async (c) => {
  const d = await fsOf(c.env).get('config/app');
  c.header('cache-control', 'public, max-age=60');
  return c.json({ minVersion: '1.0.0', latestVersion: '1.0.0', adsEnabled: true, rewardedSuggest: true, maintenance: false, ...(d?.data ?? {}) });
});

// ---------------- anonymous measurement (no auth, no identifiers; lib/events.ts) ----------------
const BODY_MAX = 16_000;
async function limitIp(c: Context<AppEnv>, prefix: PublicPrefix) {
  if (await publicLimited(c, prefix)) throw new ApiError(429, 'RATE_LIMITED', 'Too many requests, try later');
}
/** Size- and rate-limited JSON body of a public endpoint. */
async function publicBody(c: Context<AppEnv>, prefix: PublicPrefix): Promise<Record<string, unknown>> {
  await limitIp(c, prefix);
  if (Number(c.req.header('content-length') ?? 0) > BODY_MAX) throw new ApiError(413, 'TOO_LARGE', 'Body too large');
  const raw = await c.req.text();
  if (raw.length > BODY_MAX) throw new ApiError(413, 'TOO_LARGE', 'Body too large');
  return jsonBody({ req: { json: async () => JSON.parse(raw) } });
}
app.post('/v1/events', async (c) => {
  await countEvents(fsOf(c.env), todayId(), parseEvents(await publicBody(c, 'events')));
  return c.body(null, 204);
});
app.post('/v1/client-error', async (c) => {
  await saveClientError(fsOf(c.env), todayId(), parseClientError(await publicBody(c, 'error')));
  return c.body(null, 204);
});

// AdMob SSV callback (public, signature verified)
app.get('/v1/admob/ssv', async (c) => {
  const raw = new URL(c.req.url).search.slice(1);
  let p: URLSearchParams;
  try { p = await verifySsv(c.env, raw); } catch (e) {
    console.error('ssv verify failed', (e as Error).message);
    throw new ApiError(400, 'INVALID_SIGNATURE', 'Signature verification failed');
  }
  const tx = p.get('transaction_id');
  const uid = p.get('user_id');
  const kind = p.get('custom_data');
  if (!tx || !uid) return c.json({ ok: true, test: true }); // AdMob console verification ping
  const kvKey = `ssv:${tx}`;
  if (await c.env.OQ_KV.get(kvKey)) return c.json({ ok: true, duplicate: true }); // fast path
  if (!UID_RE.test(uid)) { console.error('ssv: invalid user_id', uid); return c.json({ ok: true }); }
  const fs = fsOf(c.env);
  // Durable idempotency: ssv/{transaction_id} is created (exists:false) in the same commit as the credit.
  const ssvPath = `ssv/${DOC_ID_RE.test(tx) ? tx : await sha256Hex(tx)}`;
  const marker = () => fs.create(ssvPath, { uid, kind: kind ?? null, createdAt: now() });
  if (kind === 'suggest' || kind === 'freeze') {
    for (let attempt = 0; attempt < 3; attempt++) {
      const u = await fs.get(`users/${uid}`);
      if (!u) { console.error('ssv: unknown user', uid); break; }
      try {
        if (kind === 'suggest') await fs.commit([marker(), fs.transform(`users/${uid}`, [inc('suggestCredits', 1)], { exists: true })]);
        else {
          const f = Number(u.data.freezes ?? 0);
          await fs.commit(f < 3
            ? [marker(), fs.set(`users/${uid}`, { freezes: f + 1, updatedAt: now() }, { precondition: { updateTime: u.updateTime! } })]
            : [marker()]);
        }
        break;
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 409)) throw e;
        if (await fs.get(ssvPath)) {
          await c.env.OQ_KV.put(kvKey, '1', { expirationTtl: 60 * 60 * 24 * 30 });
          return c.json({ ok: true, duplicate: true });
        }
      }
    }
  } else console.error('ssv: unknown custom_data', kind);
  await c.env.OQ_KV.put(kvKey, '1', { expirationTtl: 60 * 60 * 24 * 30 });
  return c.json({ ok: true });
});

// ---------------- authenticated ----------------
const auth = new Hono<AppEnv>();
auth.use('*', requireAuth);
auth.use('*', async (c, next) => {
  if (c.get('user').anonymous && !guestMayCall(c.req.method, c.req.path)) throw profileRequired();
  await next();
});
// Any authenticated call = the app was opened: stamp pushTokens.lastSeenAt (throttled per isolate) so reminders skip active users.
const seen = new Map<string, number>();
auth.use('*', async (c, next) => {
  await next();
  const uid = c.get('user')?.uid;
  if (!uid || c.req.path.endsWith('/push/register') || (seen.get(uid) ?? 0) > Date.now() - 5 * 60_000) return;
  seen.set(uid, Date.now());
  if (seen.size > 5000) seen.clear();
  const fs = fsOf(c.env);
  c.executionCtx.waitUntil(fs.commit([fs.set(`pushTokens/${uid}`, { lastSeenAt: now() }, { precondition: { exists: true } })]).catch(() => {}));
});
/** Same BANNED check as POST /answers, for other social actions. */
async function assertNotBanned(fs: ReturnType<typeof fsOf>, uid: string) {
  const u = await fs.get(`users/${uid}`);
  if (u?.data.banned) throw new ApiError(403, 'BANNED', 'Account is banned');
  return u;
}
/** Nickname reservation doc (atomic uniqueness). Prefix keeps ids clear of Firestore's reserved `__x__` pattern. */
const nickPath = (lower: string) => `nicknames/n_${lower}`;

auth.post('/profile', async (c) => {
  const { uid, email } = c.get('user');
  const input = validateProfile(await jsonBody(c));
  const fs = fsOf(c.env);
  const nicknameLower = input.nickname.toLowerCase();
  const [existing, same] = await Promise.all([
    fs.get(`users/${uid}`),
    fs.query({ collection: 'users', where: [['nicknameLower', 'EQUAL', nicknameLower]], limit: 2 }),
  ]);
  if (!existing?.data.createdAt || existing.data.guest) {
    const bk = await banKey(email);
    if (bk && (await fs.get(bk))) throw new ApiError(403, 'BANNED', 'Account is banned');
  }
  if (same.some((d) => d.id !== uid)) throw new ApiError(409, 'NICKNAME_TAKEN', 'Nickname already taken');
  if (existing?.data.nicknameLower !== nicknameLower) {
    const v = await moderate(c.env, input.nickname, 'nickname');
    if (v.flagged) throw new ApiError(400, 'NICKNAME_REJECTED', v.reason || 'Nickname not allowed');
  }
  const fields: Record<string, unknown> = {
    nickname: input.nickname, nicknameLower, lang: input.lang,
    gender: input.gender ?? null, birthYear: input.birthYear ?? null, ageGroup: input.ageGroup ?? null,
    updatedAt: now(),
  };
  if (!existing?.data.createdAt) {
    Object.assign(fields, {
      streak: existing?.data.streak ?? 0, bestStreak: existing?.data.bestStreak ?? 0, lastAnswerDate: existing?.data.lastAnswerDate ?? null,
      freezes: existing?.data.freezes ?? 0, suggestCredits: existing?.data.suggestCredits ?? 0,
      totalAnswers: existing?.data.totalAnswers ?? 0, totalLikesReceived: existing?.data.totalLikesReceived ?? 0,
      country: existing?.data.country ?? null, city: existing?.data.city ?? null, createdAt: now(),
    });
  }
  // Guest → member: the account counts as created now (metrics) and the guest markers go away. Answers given as a guest stay unpublished.
  const writes: Write[] = [existing?.data.guest
    ? fs.patch(`users/${uid}`, { ...fields, createdAt: now(), guest: undefined, guestAt: undefined, guestActiveAt: undefined })
    : fs.set(`users/${uid}`, fields)];
  const oldLower = existing?.data.nicknameLower as string | undefined;
  if (oldLower !== nicknameLower) {
    // reserve atomically (exists:false) with the profile write; release the previous reservation
    writes.push(fs.create(nickPath(nicknameLower), { uid, createdAt: now() }));
    if (oldLower) writes.push(fs.del(nickPath(oldLower)));
  }
  try {
    await fs.commit(writes);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 409) || writes.length === 1) throw e;
    const r = (await fs.getMany([nickPath(nicknameLower)])).get(nickPath(nicknameLower));
    if (!r) throw e;
    if (r.data.uid !== uid) throw new ApiError(409, 'NICKNAME_TAKEN', 'Nickname already taken');
    await fs.commit(writes.filter((_, i) => i !== 1)); // reservation already ours
  }
  const u = publicUser(uid, (await fs.get(`users/${uid}`))!.data);
  return c.json({ ...u, user: u });
});

auth.get('/me', async (c) => {
  const { uid, anonymous } = c.get('user');
  const fs = fsOf(c.env);
  const qid = todayId();
  const [u, a, admin] = await Promise.all([fs.get(`users/${uid}`), fs.get(`answers/${answerId(qid, uid)}`), isAdmin(c.env, uid)]);
  // `guest` describes this session, not the stored marker (still set while a freshly linked account has no profile)
  const guest = anonymous ? true : undefined;
  const pu = publicUser(uid, u?.data);
  const user = pu && { ...pu, guest };
  return c.json({ ...(user ?? { uid, profileComplete: false, guest }), user, answeredToday: !!a, todayAnswer: a ? publicAnswer(a) : null, isAdmin: admin });
});

auth.post('/location', async (c) => {
  const { uid } = c.get('user');
  const b = await jsonBody(c);
  const rl = `loc:${uid}`;
  const usedLoc = Number(await c.env.OQ_KV.get(rl)) || 0;
  if (usedLoc >= 30) throw new ApiError(429, 'RATE_LIMITED', 'Too many location updates, try later');
  await c.env.OQ_KV.put(rl, String(usedLoc + 1), { expirationTtl: 3600 });
  const lat = Math.round(num(b.lat, 'lat', -90, 90) * 100) / 100;
  const lon = Math.round(num(b.lon, 'lon', -180, 180) * 100) / 100;
  const cf = (c.req.raw as any).cf as { country?: string; city?: string } | undefined;
  let country = '', city = '';
  try {
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
    if (r.ok) {
      const g = (await r.json()) as any;
      country = String(g.countryCode || '').toUpperCase();
      city = String(g.city || g.locality || g.principalSubdivision || '');
    }
  } catch (e) { console.error('geocode failed', (e as Error).message); }
  if (!/^[A-Z]{2}$/.test(country)) { country = String(cf?.country || '').toUpperCase(); city = city || cf?.city || ''; }
  if (!/^[A-Z]{2}$/.test(country) || country === 'XX' || country === 'T1') throw new ApiError(422, 'LOCATION_UNRESOLVED', 'Could not resolve location');
  city = sanitizeKey(city, '').slice(0, 80);
  const mismatch = !!cf?.country && cf.country.toUpperCase() !== country;
  const fs = fsOf(c.env);
  await assertNotBanned(fs, uid);
  await fs.commit([fs.set(`users/${uid}`, { country, city: city || null, countrySource: 'gps', locationUpdatedAt: now(), locationMismatch: mismatch, updatedAt: now() })]);
  return c.json({ country, city: city || null });
});

// Manual country for users who deny location. Not location-verified → excluded from country/city stats buckets.
auth.post('/location/manual', async (c) => {
  const { uid, anonymous } = c.get('user');
  const country = normalizeCountry((await jsonBody(c)).country);
  if (!country) throw bad('INVALID_COUNTRY', 'country must be an ISO 3166-1 alpha-2 code');
  // Guest uids are free to create, so guests are limited per IP and never cost a KV write.
  if (anonymous) await limitIp(c, 'locman');
  else {
    const rlKey = `locman:${uid}`;
    const used = Number(await c.env.OQ_KV.get(rlKey)) || 0;
    if (used >= 10) throw new ApiError(429, 'RATE_LIMITED', 'Too many location changes, try later');
    await c.env.OQ_KV.put(rlKey, String(used + 1), { expirationTtl: 3600 });
  }
  const fs = fsOf(c.env);
  const u = await assertNotBanned(fs, uid);
  const place = { country, city: null, countrySource: 'manual', locationUpdatedAt: now(), updatedAt: now() };
  await fs.commit([!u && anonymous ? fs.create(`users/${uid}`, { ...newGuest(), totalAnswers: 0, ...place }) : fs.set(`users/${uid}`, place)]);
  return c.json({ country, city: null, source: 'manual' });
});

auth.post('/answers', async (c) => {
  const { uid, anonymous } = c.get('user');
  const b = await jsonBody(c);
  const qid = str(b.questionId, 'questionId')!;
  if (!isDayId(qid)) throw bad('INVALID_QUESTIONID');
  const optionId = oneOf(b.optionId, ['a', 'b', 'c', 'd'] as const, 'optionId', true);
  const comment = str(b.comment, 'comment', { optional: true, max: 280 });
  const guestLang = oneOf(b.lang, LANGS, 'lang', true);
  const today = todayId();
  if (qid !== today) throw new ApiError(400, 'QUESTION_CLOSED', 'Only today\'s question can be answered');
  const fs = fsOf(c.env);
  const aid = answerId(qid, uid);
  const [q, u0, prev] = await Promise.all([fs.get(`questions/${qid}`), fs.get(`users/${uid}`), fs.get(`answers/${aid}`)]);
  if (!q || q.data.status !== 'live') throw new ApiError(404, 'QUESTION_NOT_LIVE', 'Question is not live');
  if (prev) throw new ApiError(409, 'ALREADY_ANSWERED', 'Already answered');
  // A guest has no nickname. (An anonymous token can outlive the upgrade to a member by up to an hour.)
  if (u0?.data.banned) throw new ApiError(403, 'BANNED', 'Account is banned');
  if (!u0?.data.nickname) {
    if (!anonymous || comment || q.data.type === 'text') throw profileRequired();
    if (b.ageConfirmed !== true) throw bad('AGE_CONFIRM_REQUIRED', 'You must confirm you are 13 or older');
  }
  const ipCountry = normalizeCountry((c.req.raw as any).cf?.country);
  if (!u0?.data.country && !ipCountry) throw new ApiError(403, 'LOCATION_REQUIRED', 'Location required to answer');
  if (q.data.type === 'choice') {
    if (!optionId || !(q.data.options ?? []).some((o: any) => o.id === optionId)) throw bad('INVALID_OPTIONID', 'Pick a valid option');
  } else if (!comment) throw bad('COMMENT_REQUIRED', 'Text questions need an answer');
  if (comment && q.data.type === 'choice' && q.data.allowComment === false) throw bad('COMMENTS_DISABLED');

  let status: 'visible' | 'pending' = 'visible';
  let moderation: { flagged: boolean; reason: string } | undefined;
  if (comment) {
    const v = await moderate(c.env, comment);
    moderation = { flagged: v.flagged, reason: v.reason };
    if (v.flagged) status = 'pending';
  }

  await ensureRaw(fs, qid);
  const ipPath = u0?.data.nickname ? null : await guestIpPath(c.env, today, c.req.header('cf-connecting-ip') ?? '');
  let u = u0;
  for (let attempt = 0; attempt < 5; attempt++) {
    const ud = u?.data ?? {};
    const guest = !ud.nickname;
    // No stored country yet: use the one Cloudflare sees (counts for the country, never for a city).
    const geo = ud.country ? {} : { country: ipCountry, city: null, countrySource: 'ip' };
    const { country, city, countrySource } = { ...ud, ...geo } as Record<string, any>;
    const ag = (ageGroup(ud.birthYear) ?? null) as AgeGroup | null;
    const answer = {
      questionId: qid, uid, nickname: ud.nickname ?? null, country, city: city ?? null,
      gender: ud.gender ?? null, ageGroup: ag, optionId: optionId ?? null, comment: comment ?? null,
      ...(countrySource ? { countrySource } : {}),
      lang: (guest && guestLang) || (ud.lang ?? 'tr'), likes: 0, status: guest ? 'guest' : status, moderation: moderation ?? null, createdAt: now(),
    };
    const s = computeStreak({ streak: ud.streak ?? 0, bestStreak: ud.bestStreak ?? 0, lastAnswerDate: ud.lastAnswerDate, freezes: ud.freezes ?? 0 }, today);
    const progress = { ...geo, ...(guest ? { ...(ud.guestAt ? {} : newGuest()), guestActiveAt: now(), lang: answer.lang } : {}), streak: s.streak, bestStreak: s.bestStreak, lastAnswerDate: s.lastAnswerDate, freezes: s.freezes, ageGroup: ag, updatedAt: now() };
    const writes: Write[] = [
      fs.create(`answers/${aid}`, answer),
      ...answerStatsWrite(fs, qid, { optionId, country, city, gender: ud.gender, ageGroup: ag }, 1, countrySource),
      u ? fs.set(`users/${uid}`, progress, { precondition: { updateTime: u.updateTime! }, transforms: [inc('totalAnswers', 1)] })
        : fs.create(`users/${uid}`, { ...progress, totalAnswers: 1 }),
      ...(guest && ipPath ? [guestIpWrite(fs, ipPath, await fs.get(ipPath), today)] : []),
    ];
    try {
      await fs.commit(writes);
      // The answer is saved: a failed publish must not turn into an error (the cron publishes again).
      const st = (await publishStats(fs, qid).catch((e) => { console.error('publish failed', (e as Error).message); return null; }))?.get(qid)
        ?? await readRaw(fs, qid).catch(() => null);
      const user = await fs.get(`users/${uid}`);
      return c.json({
        answer: { id: aid, ...answer, createdAt: new Date().toISOString() },
        stats: st ? publicStats(st) : null,
        rank: st?.total ?? null,
        streak: { streak: s.streak, bestStreak: s.bestStreak, freezeUsed: s.freezeUsed },
        user: publicUser(uid, user?.data),
      });
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 409 && e.code === 'CONFLICT')) throw e;
      if (await fs.get(`answers/${aid}`)) throw new ApiError(409, 'ALREADY_ANSWERED', 'Already answered');
      u = await fs.get(`users/${uid}`); // user doc (or the guest IP counter) changed concurrently → retry
      if (!u && !anonymous) throw e;
    }
  }
  throw new ApiError(409, 'CONFLICT', 'Please retry');
});

auth.get('/answers', async (c) => {
  const { uid } = c.get('user');
  const qid = c.req.query('questionId') || '';
  if (!isDayId(qid)) throw bad('INVALID_QUESTIONID');
  const sort = c.req.query('sort') === 'new' ? 'new' : 'top';
  const limit = int(c.req.query('limit'), 'limit', { optional: true, min: 1, max: 50 }) ?? 20;
  const offset = int(c.req.query('cursor'), 'cursor', { optional: true, min: 0, max: 1000 }) ?? 0;
  const today = todayId();
  if (qid > today) throw new ApiError(404, 'NOT_FOUND', 'Question not available');
  const fs = fsOf(c.env);
  if (qid === today && !(await fs.get(`answers/${answerId(qid, uid)}`))) throw new ApiError(403, 'ANSWER_FIRST', 'Answer first to see others');
  const [page, blocks] = await Promise.all([
    fs.query({
      collection: 'answers',
      where: [['questionId', 'EQUAL', qid], ['status', 'EQUAL', 'visible']],
      orderBy: sort === 'top' ? [['likes', 'DESCENDING'], ['createdAt', 'DESCENDING']] : [['createdAt', 'DESCENDING']],
      limit, offset,
    }),
    fs.query({ collection: 'blocks', parent: `users/${uid}`, select: [], limit: 1000 }),
  ]);
  const blocked = new Set(blocks.map((b) => b.id));
  const liked = await fs.getMany(page.map((a) => `likes/${a.id}_${uid}`));
  const answers = page
    .map((a, i) => ({
      ...publicAnswer(a),
      likedByMe: liked.has(`likes/${a.id}_${uid}`),
      pinned: sort === 'top' && offset === 0 && i < 3 && (a.data.likes ?? 0) > 0,
    }))
    .filter((a) => !blocked.has((a as Record<string, any>).uid));
  return c.json({ answers, nextCursor: page.length === limit ? String(offset + limit) : null });
});

/** Same access rule as GET /answers: today requires own answer, future day 404. Returns stats doc data (or {}). */
async function compareStatsDoc(c: any, qid: string): Promise<Record<string, any>> {
  if (!isDayId(qid)) throw bad('INVALID_QUESTIONID');
  const { uid } = c.get('user');
  const today = todayId();
  if (qid > today) throw new ApiError(404, 'NOT_FOUND', 'Question not available');
  const fs = fsOf(c.env);
  if (qid === today && !(await fs.get(`answers/${answerId(qid, uid)}`))) throw new ApiError(403, 'ANSWER_FIRST', 'Answer first to see others');
  return (await readRaw(fs, qid)) ?? {};
}

/** Published stats for many days. Today stays locked until the caller has answered. */
const STATS_DAYS_MAX = 31;
auth.get('/stats', async (c) => {
  const { uid } = c.get('user');
  const days = [...new Set((c.req.query('days') ?? '').split(',').filter(Boolean))];
  if (!days.length || days.length > STATS_DAYS_MAX || !days.every(isDayId)) throw bad('INVALID_DAYS', `days: 1-${STATS_DAYS_MAX} dates, YYYY-MM-DD`);
  const today = todayId();
  const fs = fsOf(c.env);
  const locked = days.includes(today) && !(await fs.get(`answers/${answerId(today, uid)}`)) ? [today] : [];
  const raw = await readRawMany(fs, days.filter((d) => d <= today && !locked.includes(d)));
  return c.json({ stats: Object.fromEntries(days.map((d) => { const x = raw.get(d); return [d, x ? publicStats(x) : null]; })), locked });
});

const COMPARE_KEY_RE = /^[\p{L}\p{M}\p{N} _'’|+.,()&-]{1,100}$/u;

auth.get('/discover', async (c) => {
  const qid = c.req.query('questionId') || '';
  const { uid } = c.get('user');
  const stats = await compareStatsDoc(c, qid);
  const fs = fsOf(c.env);
  const [a, u] = await Promise.all([fs.get(`answers/${answerId(qid, uid)}`), fs.get(`users/${uid}`)]);
  return c.json(buildDiscover(stats, qid, a?.data.optionId ?? null, u?.data.country ?? null));
});

auth.get('/compare/popular', async (c) => {
  const qid = c.req.query('questionId') || '';
  const option = oneOf(c.req.query('option'), OPTION_IDS, 'option')!;
  const stats = await compareStatsDoc(c, qid);
  return c.json({ questionId: qid, option, countries: popularCountries(stats, option) });
});

auth.get('/compare', async (c) => {
  const qid = c.req.query('questionId') || '';
  const type = oneOf(c.req.query('type'), COMPARE_TYPES, 'type')!;
  const key = (v: string | undefined, name: string, optional = false) => {
    if (v === undefined || v === '') { if (optional) return undefined; throw bad('INVALID_' + name.toUpperCase()); }
    if (!COMPARE_KEY_RE.test(v) || (type === 'country' && !/^[A-Za-z]{2}$/.test(v)) || (type === 'city' && !/^[A-Za-z]{2}\|/.test(v)))
      throw bad('INVALID_' + name.toUpperCase());
    return type === 'country' ? v.toUpperCase() : v;
  };
  const a = key(c.req.query('a'), 'a')!;
  const b = key(c.req.query('b'), 'b', true);
  const stats = await compareStatsDoc(c, qid);
  const res = compareStats(stats, qid, type, a, b);
  if (!res) throw new ApiError(422, 'NOT_ENOUGH_DATA', 'Not enough data to compare');
  return c.json(res);
});

auth.post('/likes', async (c) => {
  const { uid } = c.get('user');
  const aid = checkId((await jsonBody(c)).answerId, ANSWER_ID_RE, 'answerId');
  const fs = fsOf(c.env);
  const [a] = await Promise.all([fs.get(`answers/${aid}`), assertNotBanned(fs, uid)]);
  if (!a || a.data.status !== 'visible') throw new ApiError(404, 'NOT_FOUND', 'Answer not found');
  if (a.data.uid === uid) throw new ApiError(400, 'OWN_ANSWER', 'You cannot like your own answer');
  const likePath = `likes/${aid}_${uid}`;
  const existing = await fs.get(likePath);
  const liked = !existing;
  const d = liked ? 1 : -1;
  try {
    await fs.commit([
      liked ? fs.create(likePath, { answerId: aid, uid, createdAt: now() }) : fs.del(likePath, { exists: true }),
      fs.transform(`answers/${aid}`, [inc('likes', d)], { exists: true }),
      fs.transform(`users/${a.data.uid}`, [inc('totalLikesReceived', d)]),
    ]);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 409)) throw e; // concurrent double-tap: state already as requested
  }
  const after = await fs.get(`answers/${aid}`);
  return c.json({ liked, likes: after?.data.likes ?? 0 });
});

auth.post('/reports', async (c) => {
  const { uid } = c.get('user');
  const b = await jsonBody(c);
  const aid = checkId(b.answerId, ANSWER_ID_RE, 'answerId');
  const reason = oneOf(b.reason, REPORT_REASONS, 'reason')!;
  const fs = fsOf(c.env);
  const [a] = await Promise.all([fs.get(`answers/${aid}`), assertNotBanned(fs, uid)]);
  if (!a) throw new ApiError(404, 'NOT_FOUND', 'Answer not found');
  try {
    await fs.commit([fs.create(`reports/${aid}_${uid}`, { answerId: aid, reporterUid: uid, reason, createdAt: now(), resolved: false })]);
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) return c.json({ ok: true, duplicate: true });
    throw e;
  }
  const n = await fs.count({ collection: 'reports', where: [['answerId', 'EQUAL', aid], ['resolved', 'EQUAL', false]] });
  if (n >= 3 && a.data.status === 'visible') await fs.commit([fs.set(`answers/${aid}`, { status: 'pending' }, { precondition: { exists: true } })]);
  return c.json({ ok: true });
});

auth.post('/blocks', async (c) => {
  const { uid } = c.get('user');
  const other = checkId((await jsonBody(c)).uid, UID_RE, 'uid');
  if (other === uid) throw bad('CANNOT_BLOCK_SELF');
  const fs = fsOf(c.env);
  await assertNotBanned(fs, uid);
  await fs.commit([fs.set(`users/${uid}/blocks/${other}`, { createdAt: now() }, { merge: false })]);
  return c.json({ ok: true });
});
auth.delete('/blocks/:uid', async (c) => {
  const { uid } = c.get('user');
  const other = checkId(c.req.param('uid'), UID_RE, 'uid');
  const fs = fsOf(c.env);
  await assertNotBanned(fs, uid);
  await fs.commit([fs.del(`users/${uid}/blocks/${other}`)]);
  return c.json({ ok: true });
});

auth.post('/translate', async (c) => {
  const { uid } = c.get('user');
  const b = await jsonBody(c);
  const aid = checkId(b.answerId, ANSWER_ID_RE, 'answerId');
  const target = oneOf(b.target, LANGS, 'target')!;
  const fs = fsOf(c.env);
  await assertNotBanned(fs, uid);
  // same reveal rule as GET /answers: today's answers only after answering (answerId starts with its question day)
  const qid = aid.slice(0, 10);
  if (qid === todayId() && aid !== answerId(qid, uid) && !(await fs.get(`answers/${answerId(qid, uid)}`)))
    throw new ApiError(403, 'ANSWER_FIRST', 'Answer first to see others');
  const key = `tr:${aid}:${target}`;
  const cached = await c.env.OQ_KV.get(key);
  if (cached !== null) return c.json({ text: cached, cached: true });
  if (!c.env.ANTHROPIC_API_KEY) throw new ApiError(503, 'AI_DISABLED', 'Translation unavailable');
  const a = await fs.get(`answers/${aid}`);
  if (!a || a.data.status !== 'visible' || !a.data.comment) throw new ApiError(404, 'NOT_FOUND', 'Nothing to translate');
  const text = a.data.lang === target ? a.data.comment : await translate(c.env, a.data.comment, a.data.lang, target);
  await c.env.OQ_KV.put(key, text, { expirationTtl: 60 * 60 * 24 * 30 });
  return c.json({ text });
});

auth.post('/suggestions', async (c) => {
  const { uid } = c.get('user');
  const b = await jsonBody(c);
  const text = str(b.text, 'text', { min: 10, max: 200 })!;
  if (b.showName !== undefined && typeof b.showName !== 'boolean') throw bad('INVALID_SHOWNAME', 'showName must be boolean');
  const showName = b.showName === true;
  // Suggestions are always reviewed by an admin (status 'pending'); the free local filter just marks them.
  const lf = checkText(text);
  const moderation = { flagged: lf.flagged, reason: lf.flagged ? `local:${lf.reason}` : '' };
  const fs = fsOf(c.env);
  for (let attempt = 0; attempt < 3; attempt++) {
    const u = await fs.get(`users/${uid}`);
    if (!u?.data.nickname) throw new ApiError(403, 'PROFILE_REQUIRED', 'Complete your profile first');
    if (u.data.banned) throw new ApiError(403, 'BANNED', 'Account is banned');
    if ((u.data.suggestCredits ?? 0) <= 0) throw new ApiError(403, 'NO_CREDIT', 'No suggestion credits');
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20);
    try {
      await fs.commit([
        fs.set(`users/${uid}`, { updatedAt: now() }, { precondition: { updateTime: u.updateTime! }, transforms: [inc('suggestCredits', -1)] }),
        fs.create(`suggestions/${id}`, { uid, nickname: u.data.nickname, text, lang: u.data.lang ?? 'tr', status: 'pending', showName, moderation, createdAt: now() }),
      ]);
      return c.json({ ok: true, id, suggestCredits: (u.data.suggestCredits ?? 0) - 1 });
    } catch (e) { if (!(e instanceof ApiError && e.status === 409)) throw e; }
  }
  throw new ApiError(409, 'CONFLICT', 'Please retry');
});

auth.post('/push/register', async (c) => {
  const { uid, anonymous } = c.get('user');
  if (anonymous) await limitIp(c, 'push'); // one free guest token could otherwise write without end
  const b = await jsonBody(c);
  const token = str(b.token, 'token', { max: 300 })!;
  if (!/^(ExponentPushToken|ExpoPushToken)\[.+\]$/.test(token)) throw bad('INVALID_TOKEN', 'Expo push token expected');
  const platform = oneOf(b.platform, ['ios', 'android', 'web'] as const, 'platform')!;
  const lang = oneOf(b.lang, LANGS, 'lang')!;
  const tz = str(b.tz, 'tz', { max: 64 })!;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { throw bad('INVALID_TZ'); }
  const notifHour = int(b.notifHour, 'notifHour', { optional: true, min: 0, max: 23 }) ?? 10;
  const fs = fsOf(c.env);
  await fs.commit([fs.set(`pushTokens/${uid}`, { token, platform, lang, tz, notifHour, updatedAt: now(), lastSeenAt: now() }, { merge: false })]);
  return c.json({ ok: true });
});

auth.delete('/push/register', async (c) => {
  const { uid } = c.get('user');
  const fs = fsOf(c.env);
  await fs.commit([fs.del(`pushTokens/${uid}`)]);
  return c.json({ ok: true });
});

/** Moves a guest's data into the signed-in account, then deletes the guest. Safe to repeat after any failure. */
auth.post('/guest/merge', async (c) => {
  const { uid } = c.get('user');
  const token = str((await jsonBody(c)).guestToken, 'guestToken', { max: 5000 })!;
  // 400, not 401: the app answers a 401 by refreshing the *member* token
  const guest = await verifyIdToken(c.env, token).catch((e) => { throw e instanceof ApiError && e.status === 401 ? bad('INVALID_GUESTTOKEN', e.message) : e; });
  if (!guest.anonymous || guest.uid === uid) throw bad('INVALID_GUESTTOKEN', 'guestToken must belong to another, anonymous user');
  const fs = fsOf(c.env);
  const [me, g] = await Promise.all([fs.get(`users/${uid}`), fs.get(`users/${guest.uid}`)]);
  memberOrThrow(me);
  if (g?.data.nickname) throw new ApiError(409, 'NOT_A_GUEST', 'This guest already became an account');
  const result = await mergeGuestAnswers(fs, guest.uid, uid, todayId());
  if (!g?.data.banned) await moveFriendLinks(fs, guest.uid, uid);
  await deleteAccount(c.env, guest.uid);
  return c.json(result);
});

auth.delete('/account', async (c) => {
  const { uid, email } = c.get('user');
  // Body is optional (older clients send none); iOS Apple users send a fresh appleAuthorizationCode.
  const raw = await c.req.text().catch(() => '');
  let appleCode: string | undefined;
  if (raw.trim()) {
    let b: Record<string, unknown>;
    try { b = obj(JSON.parse(raw)); } catch (e) { if (e instanceof ApiError) throw e; throw bad('INVALID_JSON', 'Body must be JSON'); }
    appleCode = str(b.appleAuthorizationCode, 'appleAuthorizationCode', { optional: true, max: 2000 });
  }
  await deleteAccount(c.env, uid, email, appleCode);
  return c.json({ ok: true });
});

const gone = (e: unknown) => e instanceof ApiError && (e.status === 409 || e.status === 404);
export async function deleteAccount(env: AppEnv['Bindings'], uid: string, email?: string | null, appleAuthorizationCode?: string) {
  const fs = fsOf(env);
  const [me, answers, myLikes, suggestions, blocks] = await Promise.all([
    fs.get(`users/${uid}`),
    fs.queryAll({ collection: 'answers', where: [['uid', 'EQUAL', uid]] }),
    fs.queryAll({ collection: 'likes', where: [['uid', 'EQUAL', uid]] }),
    fs.queryAll({ collection: 'suggestions', where: [['uid', 'EQUAL', uid]], select: [] }),
    fs.queryAll({ collection: 'blocks', parent: `users/${uid}`, select: [] }),
  ]);
  const writes: Write[] = suggestions.length ? await clearSuggestedBy(fs, uid) : [];
  const days = [...new Set(answers.map((a) => a.data.questionId as string))];
  await ensureRaw(fs, days);
  const myAnswerIds = new Set(answers.map((a) => a.id));
  // likes this user gave → decrement others' counters
  for (const l of myLikes) {
    writes.push(fs.del(l.path));
    const aid = l.data.answerId as string;
    if (myAnswerIds.has(aid)) continue;
    writes.push(fs.transform(`answers/${aid}`, [inc('likes', -1)], { exists: true }));
    const authorUid = aid.slice(11); // `${YYYY-MM-DD}_${uid}`
    if (authorUid) writes.push(fs.transform(`users/${authorUid}`, [inc('totalLikesReceived', -1)], { exists: true }));
  }
  // own answers: decrement stats, delete likes on them, delete answer
  const own: Write[][] = [];
  for (const a of answers as Doc[]) {
    const d = a.data;
    // paired so that a retry after a partial failure never counts the same answer down twice
    own.push([...answerStatsWrite(fs, d.questionId, { optionId: d.optionId, country: d.country, city: d.city, gender: d.gender, ageGroup: d.ageGroup }, -1, d.countrySource), fs.del(a.path, { exists: true })]);
  }
  // 30 answers per query: one query each would pass the 50 subrequests a free-plan invocation may make, and deletion would never finish
  for (const ids of chunk(answers.filter((a) => (a.data.likes ?? 0) > 0).map((a) => a.id), 30))
    for (const l of await fs.queryAll({ collection: 'likes', where: [['answerId', 'IN', ids]], select: [] })) writes.push(fs.del(l.path));
  for (const s of [...suggestions, ...blocks]) writes.push(fs.del(s.path));
  writes.push(fs.del(`pushTokens/${uid}`), fs.del(`users/${uid}`), fs.del(`admins/${uid}`));
  if (me?.data.nicknameLower) writes.push(fs.del(nickPath(me.data.nicknameLower)));
  // banned accounts keep a minimal hashed-email record so they cannot simply re-register (privacy policy §6)
  const bk = me?.data.banned ? await banKey(email) : null;
  if (bk) writes.push(fs.set(bk, { createdAt: now() }, { merge: false }));
  for (const part of chunk(own, WRITE_BATCH / 2)) {
    try { await fs.commit(part.flat()); } catch (e) {
      if (!gone(e)) throw e;
      for (const pair of part) for (let attempt = 0; ; attempt++) {
        try { await fs.commit(pair); break; } catch (x) {
          // already deleted → done; otherwise the counters doc was busy → retry, never leave the answer behind silently
          if (!gone(x) || attempt >= 4) throw x;
          if (!(await fs.get((pair[pair.length - 1] as { delete: string }).delete.slice(fs.root.length + 1)))) break;
        }
      }
    }
  }
  await publishStats(fs, days).catch((e) => console.error('publish after delete failed', (e as Error).message));
  await deleteFriendLinksOf(fs, uid);
  // writes with exists-preconditions may fail if targets vanished; commit those individually-tolerant
  for (const w of chunk(writes, WRITE_BATCH)) {
    try { await fs.commit(w); } catch (e) {
      if (!gone(e)) throw e;
      for (const single of w) { try { await fs.commit([single]); } catch {} }
    }
  }
  // Best-effort Sign in with Apple revocation (never blocks deletion; logs internally).
  if (appleAuthorizationCode) await revokeAppleToken(env, appleAuthorizationCode);
  await deleteAuthUser(env, uid);
}

app.route('/v1', auth);
export default app;
