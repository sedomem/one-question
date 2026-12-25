import { Hono, type Context } from 'hono';
import type { AppEnv } from '../env';
import { answerId, fsOf, pickLang, requireAuth, todayId } from '../lib/domain';
import { Ts } from '../lib/fsvalue';
import { sendPush } from '../lib/push';
import { isAndroidUA } from '../lib/share';
import { bytesToB64url } from '../lib/crypto';
import { ApiError, bad, isDayId, jsonBody, oneOf, str } from '../lib/util';
import { OPTION_IDS } from '../lib/compare';
import {
  friendCode, friendPush, inLinkWindow, isFriendCode, linkState, ownerDay, ownerKey, renderFriendHtml,
  LINKS_PER_DAY, LINK_TTL_MS, LIST_LIMIT, type ClosedReason, type FriendLink, type FriendPageOpts, type Guess, type Lang,
} from '../lib/friend';

const app = new Hono<AppEnv>();
const isPublic = (q: { data: Record<string, any> } | null | undefined) => !!q && (q.data.status === 'live' || q.data.status === 'archived');
const conflict = (e: unknown) => e instanceof ApiError && e.status === 409;

// ---------- owner (authenticated) ----------
app.post('/v1/friend/links', requireAuth, async (c) => {
  const { uid } = c.get('user');
  const qid = str((await jsonBody(c)).questionId, 'questionId')!;
  if (!isDayId(qid)) throw bad('INVALID_QUESTIONID');
  const today = todayId();
  if (!inLinkWindow(qid, today)) throw bad('QUESTION_CLOSED', 'Only questions of the last 7 days can be shared');
  const fs = fsOf(c.env);
  const [q, u, a] = await Promise.all([fs.get(`questions/${qid}`), fs.get(`users/${uid}`), fs.get(`answers/${answerId(qid, uid)}`)]);
  if (u?.data.banned) throw new ApiError(403, 'BANNED', 'Account is banned');
  if (!isPublic(q)) throw new ApiError(404, 'QUESTION_NOT_LIVE', 'Question is not live');
  if (q!.data.type !== 'choice') throw bad('CHOICE_ONLY', 'Only choice questions can be shared');
  const optionIds = ((q!.data.options ?? []) as { id: string }[]).map((o) => o.id);
  if (!a || a.data.status === 'hidden' || !optionIds.includes(a.data.optionId)) throw new ApiError(403, 'ANSWER_FIRST', 'Answer the question first');
  const dayKey = ownerDay(uid, qid, today);
  if ((await fs.count({ collection: 'friendLinks', where: [['ownerDay', 'EQUAL', dayKey]] })) >= LINKS_PER_DAY)
    throw new ApiError(429, 'LINK_LIMIT', 'Too many links for this question today');
  const at = new Date();
  const link = {
    ownerUid: uid, ownerName: u?.data.nickname ?? null, ownerKey: ownerKey(uid, at.toISOString()), ownerDay: dayKey,
    lang: u?.data.lang === 'en' ? 'en' : 'tr', questionId: qid, optionId: a.data.optionId, optionIds,
    createdAt: at, expiresAt: new Date(at.getTime() + LINK_TTL_MS), guessCount: 0, guesses: [], lastGuess: null,
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = friendCode();
    try {
      await fs.commit([fs.create(`friendLinks/${code}`, link)]);
      return c.json({ code, url: `${c.env.API_ORIGIN}/t/${code}` });
    } catch (e) { if (!conflict(e)) throw e; }
  }
  throw new ApiError(409, 'CONFLICT', 'Please retry');
});

app.get('/v1/friend/links', requireAuth, async (c) => {
  const { uid } = c.get('user');
  const fs = fsOf(c.env);
  const links = await fs.query<FriendLink>({
    collection: 'friendLinks', where: [['ownerKey', 'GREATER_THAN', ownerKey(uid, '')], ['ownerKey', 'LESS_THAN', ownerKey(uid, '~')]],
    orderBy: [['ownerKey', 'DESCENDING']], limit: LIST_LIMIT,
  });
  const questions = links.length ? await fs.getMany(links.map((l) => `questions/${l.data.questionId}`)) : new Map();
  const want = c.req.query('lang');
  return c.json(links.flatMap(({ id, data: l }) => {
    const q = questions.get(`questions/${l.questionId}`);
    if (!q) return [];
    const lang = want === 'tr' || want === 'en' ? want : l.lang;
    return [{
      code: id, questionId: l.questionId, questionText: pickLang(q.data.text, lang),
      options: (q.data.options ?? []).map((o: any) => ({ id: o.id, tr: o.tr, en: o.en, text: pickLang(o, lang) })),
      optionId: l.optionId, createdAt: l.createdAt, guesses: l.guesses ?? [],
    }];
  }));
});

// ---------- friend (public) ----------
async function limited(c: Context<AppEnv>): Promise<boolean> {
  const ip = c.req.header('cf-connecting-ip');
  if (!ip || !c.env.RL_PUBLIC) return false;
  return !(await c.env.RL_PUBLIC.limit({ key: `friend:${ip}` })).success;
}

function page(c: Context<AppEnv>, status: number, o: { lang: Lang; closed?: ClosedReason; link?: FriendPageOpts['link'] }) {
  const nonce = bytesToB64url(crypto.getRandomValues(new Uint8Array(16)));
  const body = renderFriendHtml({
    ...o, nonce, origin: new URL(c.req.url).origin, android: isAndroidUA(c.req.header('user-agent')),
    appStoreUrl: (c.env as { APP_STORE_URL?: string }).APP_STORE_URL,
  });
  return new Response(body, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow',
      'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
      'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  });
}

app.get('/t/:code', async (c) => {
  // Only used while the link (and so its language) is unknown.
  const guessLang: Lang = /^\s*tr\b/i.test(c.req.header('accept-language') ?? 'tr') ? 'tr' : 'en';
  if (await limited(c)) return page(c, 429, { lang: guessLang, closed: 'rate' });
  const code = c.req.param('code');
  if (!isFriendCode(code)) return page(c, 404, { lang: guessLang, closed: 'unknown' });
  try {
    const fs = fsOf(c.env);
    const d = await fs.get<FriendLink>(`friendLinks/${code}`);
    const q = d && (await fs.get(`questions/${d.data.questionId}`));
    if (!d || !isPublic(q)) return page(c, 404, { lang: d?.data.lang ?? guessLang, closed: 'unknown' });
    const { lang, ownerName } = d.data;
    const state = linkState(d.data);
    return page(c, state === 'expired' ? 410 : 200, {
      lang, closed: state === 'open' ? undefined : state,
      link: { code, ownerName, question: pickLang(q!.data.text, lang), options: (q!.data.options ?? []).map((o: any) => ({ id: o.id, text: pickLang(o, lang) })) },
    });
  } catch (e) {
    console.error('friend page', (e as Error).message);
    return page(c, 503, { lang: guessLang, closed: 'error' });
  }
});

app.post('/t/:code/guess', async (c) => {
  c.header('cache-control', 'no-store');
  if (await limited(c)) throw new ApiError(429, 'RATE_LIMITED', 'Too many requests, try again in a minute');
  const code = c.req.param('code');
  if (!isFriendCode(code)) throw new ApiError(404, 'LINK_NOT_FOUND', 'Link not found');
  const b = await jsonBody(c);
  const guess = oneOf(b.guess, OPTION_IDS, 'guess')!;
  const own = oneOf(b.own, OPTION_IDS, 'own')!;
  const fs = fsOf(c.env);
  const path = `friendLinks/${code}`;
  for (let attempt = 0; attempt < 8; attempt++) {
    const d = await fs.get<FriendLink>(path);
    if (!d) throw new ApiError(404, 'LINK_NOT_FOUND', 'Link not found');
    const l = d.data;
    const state = linkState(l);
    if (state === 'expired') throw new ApiError(410, 'LINK_EXPIRED', 'Link has expired');
    if (state === 'full') throw new ApiError(410, 'LINK_FULL', 'Link has reached its guess limit');
    if (!l.optionIds.includes(guess)) throw bad('INVALID_GUESS', 'Pick a valid option');
    if (!l.optionIds.includes(own)) throw bad('INVALID_OWN', 'Pick a valid option');
    const correct = guess === l.optionId, same = own === l.optionId;
    const entry = { correct, same, createdAt: Ts.now() };
    // ISO strings read back from Firestore are re-wrapped so they stay timestamps.
    const guesses = [...(l.guesses ?? []).map((g: Guess) => ({ ...g, createdAt: new Ts(g.createdAt) })), entry];
    try {
      // The updateTime precondition makes read + cap check + write one atomic step.
      await fs.commit([fs.set(path, { guessCount: l.guessCount + 1, guesses, lastGuess: entry }, { precondition: { updateTime: d.updateTime! } })]);
    } catch (e) {
      if (!conflict(e)) throw e;
      await new Promise((r) => setTimeout(r, Math.random() * 40 * (attempt + 1)));
      continue;
    }
    if (l.guessCount < 3) c.executionCtx.waitUntil(notifyOwner(c.env, l.ownerUid).catch((e) => console.error('friend push', (e as Error).message)));
    return c.json({ ownerOption: l.optionId, correct, same });
  }
  throw new ApiError(409, 'CONFLICT', 'Please retry');
});

async function notifyOwner(env: AppEnv['Bindings'], uid: string) {
  const fs = fsOf(env);
  const t = await fs.get(`pushTokens/${uid}`);
  if (t?.data.token) await sendPush(env, fs, [{ uid, to: t.data.token, ...friendPush(t.data.lang), data: { type: 'friend_guess' } }]);
}

export default app;
