import { Hono } from 'hono';
import type { AppEnv, Env } from '../env';
import { fsOf, requireAuth, requireAdmin, now, todayId, publicUser, publicAnswer } from '../lib/domain';
import type { Firestore, Write } from '../lib/firestore';
import { adminAI, adminTranslate, translate, smartModel } from '../lib/ai';
import { Ts } from '../lib/fsvalue';
import { ApiError, bad, obj, str, oneOf, int, parseQuote, isDayId, addDays, validateQuestion, extractJson, parseImport, chunk, privacyStats, checkId, dayParam, UID_RE, DOC_ID_RE, ANSWER_ID_RE, LANGS, jsonBody, WRITE_BATCH, type QuestionInput } from '../lib/util';
import { sendNotification } from '../cron';
import { QUALITY_CRITERIA, qualityTotal, autoMetrics, type QualityScores } from '../lib/quality';
import { buildCardData } from '../lib/cards';
import { readRaw } from '../lib/stats';
import { clearSuggestedBy } from '../lib/guest';
import { deleteFriendLinksOf } from '../lib/friend';
import { adminAnswerRow, ADMIN_ANSWER_STATUSES, ADMIN_ANSWER_OPTIONS, ADMIN_ANSWER_PAGE } from '../lib/answers';

const admin = new Hono<AppEnv>();
admin.use('*', requireAuth);

// bootstrap: only auth, not admin
admin.post('/bootstrap', async (c) => {
  const user = c.get('user');
  const fs = fsOf(c.env);
  const any = await fs.query({ collection: 'admins', limit: 1, select: [] });
  if (any.length) throw new ApiError(403, 'ALREADY_BOOTSTRAPPED', 'Admins already exist');
  // Email must be verified (Google sign-in is verified; email/password accounts must complete verification first).
  if (!user.email || user.emailVerified !== true || !c.env.ADMIN_EMAIL || user.email.toLowerCase() !== c.env.ADMIN_EMAIL.toLowerCase())
    throw new ApiError(403, 'FORBIDDEN', 'Not allowed');
  await fs.commit([fs.create(`admins/${user.uid}`, { email: user.email, createdAt: now() })]);
  return c.json({ ok: true, uid: user.uid });
});

admin.use('*', requireAdmin);

// ---------- questions ----------
admin.get('/questions', async (c) => {
  const t = todayId();
  const docs = await fsOf(c.env).query({
    collection: 'questions',
    where: [['__name__', 'GREATER_THAN_OR_EQUAL', `questions/${addDays(t, -30)}`], ['__name__', 'LESS_THAN_OR_EQUAL', `questions/${addDays(t, 60)}`]],
    orderBy: [['__name__', 'ASCENDING']],
  });
  return c.json({ questions: docs.map((d) => ({ id: d.id, ...d.data })) });
});
// Bulk JSON import: upsert by date; existing dates are skipped unless overwrite:true. Invalid payload → 400 with per-item errors, nothing written.
admin.post('/questions/import', async (c) => {
  const { items, overwrite, errors } = parseImport(await jsonBody(c));
  if (errors.length) return c.json({ error: { code: 'INVALID_IMPORT', message: `${errors.length} invalid question(s)`, details: errors } }, 400);
  const fs = fsOf(c.env);
  const existing = await fs.getMany(items.map((i) => `questions/${i.id}`));
  const created: string[] = [], updated: string[] = [], skipped: string[] = [];
  const writes: Write[] = [];
  for (const { id, q } of items) {
    const path = `questions/${id}`;
    if (!existing.has(path)) { writes.push(fs.create(path, { ...questionFields(q), createdAt: now() })); created.push(id); }
    // a replaced question is a different one: it must not keep the name of whoever suggested the old one
    else if (overwrite) { writes.push(fs.set(path, { ...questionFields(q), suggestedBy: null, suggestionId: null })); updated.push(id); }
    else skipped.push(id);
  }
  for (const part of chunk(writes, WRITE_BATCH)) await fs.commit(part);
  return c.json({ ok: true, created, updated, skipped });
});
admin.get('/questions/:id', async (c) => {
  const d = await fsOf(c.env).get(`questions/${dayParam(c.req.param('id'))}`);
  if (!d) throw new ApiError(404, 'NOT_FOUND', 'Question not found');
  let auto = null;
  if (d.data.status === 'live' || d.data.status === 'archived') {
    const st = await readRaw(fsOf(c.env), d.id);
    auto = autoMetrics(st ?? undefined, Array.isArray(d.data.options) ? d.data.options.length : 2);
  }
  return c.json({ question: { id: d.id, ...d.data }, auto });
});
admin.get('/questions/:id/card-data', async (c) => {
  const fs = fsOf(c.env);
  const id = dayParam(c.req.param('id'));
  const [q, st] = await Promise.all([fs.get(`questions/${id}`), readRaw(fs, id)]);
  if (!q) throw new ApiError(404, 'NOT_FOUND', 'Question not found');
  if (q.data.status !== 'live' && q.data.status !== 'archived') throw new ApiError(422, 'NOT_PUBLISHED', 'Cards need a live or archived question');
  return c.json({ card: buildCardData(id, q.data, st ?? undefined) });
});

admin.put('/questions/:id/quality', async (c) => {
  const id = dayParam(c.req.param('id'));
  const b = obj(await jsonBody(c));
  const sc = obj(b.scores);
  const scores = {} as QualityScores;
  for (const k of QUALITY_CRITERIA) scores[k] = int(sc[k], k, { min: 1, max: 5 })!;
  const note = str(b.note, 'note', { optional: true, max: 300 });
  const fs = fsOf(c.env);
  if (!(await fs.get(`questions/${id}`))) throw new ApiError(404, 'NOT_FOUND', 'Question not found');
  const quality = { scores, total: qualityTotal(scores), ...(note ? { note } : {}), updatedAt: now() };
  await fs.commit([fs.set(`questions/${id}`, { quality })]);
  return c.json({ quality: { ...quality, updatedAt: quality.updatedAt.iso } });
});
function questionFields(q: QuestionInput) {
  return {
    text: q.text, type: q.type, options: q.type === 'choice' ? q.options : null,
    allowComment: q.allowComment, category: q.category, status: q.status, sponsor: q.sponsor ?? null, quote: q.quote ?? null, updatedAt: now(),
  };
}
admin.post('/questions', async (c) => {
  const b = await jsonBody(c);
  const id = b.id ?? b.date;
  if (!isDayId(id)) throw bad('INVALID_ID', 'id must be YYYY-MM-DD');
  const q = validateQuestion(b);
  const fs = fsOf(c.env);
  try {
    await fs.commit([fs.create(`questions/${id}`, { ...questionFields(q), createdAt: now() })]);
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) throw new ApiError(409, 'EXISTS', 'A question already exists on this date');
    throw e;
  }
  return c.json({ question: { id, ...(await fs.get(`questions/${id}`))!.data } }, 201);
});
admin.put('/questions/:id', async (c) => {
  const id = c.req.param('id');
  if (!isDayId(id)) throw bad('INVALID_ID');
  const b = await jsonBody(c);
  const q = validateQuestion(b);
  if (b.suggestedBy !== undefined && b.suggestedBy !== null && typeof b.suggestedBy !== 'string') throw bad('INVALID_SUGGESTEDBY', 'suggestedBy must be a string or null');
  const fs = fsOf(c.env);
  const ex = await fs.get(`questions/${id}`);
  const fields: Record<string, unknown> = questionFields(q);
  if (!ex) fields.createdAt = now();
  // null removes the name; any string leaves the stored name as it is (names only ever come from a consenting suggestion)
  if (b.suggestedBy === null) fields.suggestedBy = null;
  await fs.commit([fs.set(`questions/${id}`, fields)]);
  return c.json({ question: { id, ...(await fs.get(`questions/${id}`))!.data } });
});
admin.delete('/questions/:id', async (c) => {
  const fs = fsOf(c.env);
  await fs.commit([fs.del(`questions/${dayParam(c.req.param('id'))}`)]);
  return c.json({ ok: true });
});

// ---------- AI ----------
const GEN_SYSTEM = `You write daily questions for "One Question", an app where the whole world answers one question per day and compares answers by country, city, gender and age.
The goal: people send the question to a friend or ask it at the dinner table, and a real conversation starts ("You would really pick that?").
A good question:
- is a relatable everyday dilemma, habit or small confession about friends, family, home, food, phones, time, manners, work, school or travel; everyone has a personal answer without special knowledge;
- divides people who know each other: at least two options are honestly tempting, and nobody looks stupid, bad or wrong for any of them. No obvious "right" answer, no trivia;
- makes people want to tell their own story or guess what the other person would say;
- is concrete and specific (a situation), not abstract ("What is happiness?") and not a bland favourite ("What is your favourite colour?");
- is short (max 120 chars), one single question, in warm spoken language, not a survey;
- works in every country: no local brands, celebrities, holidays, laws, school systems or currencies, and nothing that assumes a certain income, climate, family type or religion.
Never write about politics, elections, war, nations or stereotypes about them, religion, sex, dating intimacy or bodies, medical or mental health, diets or weight, self-harm, death, violence, crime, drugs, alcohol, smoking or gambling. Everything must be safe for ages 13+. Never ask for personal data.
Options: clearly different from each other, no overlaps, together they cover most people; no "other", "both", "none" or "it depends"; similar length and tone, so none stands out as the expected one. Prefer 2 options for a sharp dilemma, 3-4 when there really are that many types of people.
Within one batch vary topic, situation and sentence structure.
Style examples (do not reuse): "Your friend is 20 minutes late. What do you do?" / "The last slice is on the plate. Do you take it?"
Each question has 2-4 short answer options (max 40 chars each). Provide natural Turkish (tr) and English (en) for everything.
Each question also gets a "quote" (Günün Sözü): ONE original, short (max 110 chars), thought-provoking sentence tied directly to that question's theme.
Quote rules: write it yourself — never attribute it to or imitate a real author or famous person, no names, no quotation marks; avoid motivational clichés; vary style and structure between questions;
natural Turkish (tr) with an English (en) that keeps the same meaning (not word-for-word).
Reply ONLY with a JSON array, no prose.`;
export async function generateDrafts(env: Env, count: number, category?: string, seed?: string, avoidQuotes: string[] = []) {
  const avoid = avoidQuotes.length ? `\nDo not repeat or closely paraphrase these recent quotes: ${JSON.stringify(avoidQuotes.slice(0, 20))}` : '';
  const prompt = `${seed ? `Turn this user suggestion into a polished question: "${seed}"\n` : ''}Generate ${count} question(s)${category ? ` in category "${category}"` : ''}.
Schema: [{"category": string, "text": {"tr": string, "en": string}, "type": "choice", "options": [{"id": "a", "tr": string, "en": string}, ...], "allowComment": true, "quote": {"tr": string, "en": string}}]${avoid}`;
  const out = await adminAI(env, { system: GEN_SYSTEM, prompt, maxTokens: 400 + count * 420, json: true });
  let arr: unknown;
  try { arr = extractJson(out); } catch { throw new ApiError(502, 'AI_BAD_OUTPUT', 'AI returned invalid JSON'); }
  if (!Array.isArray(arr)) arr = [arr];
  const drafts: (QuestionInput & { status: 'draft' })[] = [];
  for (const d of arr as unknown[]) {
    // A bad quote never drops the question: it is just left out (admin can regenerate it).
    // AI quotes are approved by default (owner decision 2026-12-21); the admin can untick approval in the editor.
    let quote; try { const pq = parseQuote((d as any)?.quote); quote = pq && { ...pq, approved: true }; } catch { quote = undefined; }
    try { drafts.push({ ...validateQuestion({ ...(d as object), quote: undefined, status: 'draft', category: (d as any)?.category ?? category ?? '' }), quote, status: 'draft' }); } catch {}
  }
  return drafts;
}
admin.post('/ai/generate', async (c) => {
  const b = await jsonBody(c);
  const count = int(b.count, 'count', { optional: true, min: 1, max: 10 }) ?? 5;
  const category = str(b.category, 'category', { optional: true, max: 60 });
  const drafts = await generateDrafts(c.env, count, category, undefined, await recentQuotes(c.env));
  if (!drafts.length) throw new ApiError(502, 'AI_BAD_OUTPUT', 'AI returned no valid drafts');
  return c.json({ drafts });
});
/** Turkish texts of quotes stored in the last 30 / next 30 days, so the AI can avoid repeats. Best effort. */
async function recentQuotes(env: Env): Promise<string[]> {
  const t = todayId();
  try {
    const docs = await fsOf(env).query({
      collection: 'questions', select: ['quote'],
      where: [['__name__', 'GREATER_THAN_OR_EQUAL', `questions/${addDays(t, -30)}`], ['__name__', 'LESS_THAN_OR_EQUAL', `questions/${addDays(t, 30)}`]],
    });
    return docs.map((d) => (d.data as any).quote?.tr).filter((x): x is string => typeof x === 'string' && !!x).slice(-20);
  } catch { return []; }
}
const QUOTE_SYSTEM = `You write "Günün Sözü" (quote of the day) for "One Question", an app where the world answers one question per day.
Write ONE original, short (max 110 chars), thought-provoking sentence tied directly to the given question's theme.
Never attribute it to or imitate a real author or famous person, no names, no quotation marks; avoid motivational clichés.
Natural Turkish (tr) and an English (en) with the same meaning. Reply ONLY with JSON: {"tr": string, "en": string}.`;
async function generateQuote(env: Env, text: { tr: string; en?: string }, avoid: string[]) {
  const prompt = `Question (tr): ${JSON.stringify(text.tr)}${text.en ? `\nQuestion (en): ${JSON.stringify(text.en)}` : ''}${avoid.length ? `\nDo not repeat or closely paraphrase: ${JSON.stringify(avoid.slice(0, 20))}` : ''}`;
  const out = await adminAI(env, { system: QUOTE_SYSTEM, prompt, maxTokens: 200, json: true });
  let quote;
  try { const pq = parseQuote(extractJson(out)); quote = pq && { ...pq, approved: true }; } catch { quote = undefined; }
  if (!quote) throw new ApiError(502, 'AI_BAD_OUTPUT', 'AI returned no valid quote');
  return quote;
}
// Regenerate only the quote for one question (on demand from the editor; the normal flow gets quotes from /ai/generate).
admin.post('/ai/quote', async (c) => {
  const b = obj(await jsonBody(c));
  const t = obj(b.text);
  const text = { tr: str(t.tr, 'text_tr', { max: 300 })!, en: str(t.en, 'text_en', { optional: true, max: 300 }) ?? '' };
  const previous = str(b.previous, 'previous', { optional: true, max: 300 });
  const avoid = [...(previous ? [previous] : []), ...(await recentQuotes(c.env))];
  return c.json({ quote: await generateQuote(c.env, text, avoid) });
});
// Fills the quote of today's/future questions that have none; never touches an existing quote. The admin panel calls it in small batches,
// so the ids found by one scan are reused for a few minutes instead of reading every future question again on each call.
const missingQuotes = new WeakMap<Env, { exp: number; ids: string[] }>();
admin.post('/ai/quotes/missing', async (c) => {
  const limit = int((await jsonBody(c)).limit, 'limit', { optional: true, min: 1, max: 10 }) ?? 10;
  const fs = fsOf(c.env);
  const t = todayId();
  const lacks = (q: Record<string, any>) => ['draft', 'scheduled', 'live'].includes(q.status) && !q.quote?.tr && !!q.text?.tr;
  let scan = missingQuotes.get(c.env);
  if (!scan || scan.exp < Date.now() || !scan.ids.length) {
    const docs = await fs.query({ collection: 'questions', select: ['text', 'status', 'quote'], where: [['__name__', 'GREATER_THAN_OR_EQUAL', `questions/${t}`]], orderBy: [['__name__', 'ASCENDING']] });
    missingQuotes.set(c.env, (scan = { exp: Date.now() + 5 * 60_000, ids: docs.filter((d) => lacks(d.data)).map((d) => d.id) }));
  }
  const batch = scan.ids.splice(0, limit);
  const docs = await fs.getMany(batch.map((id) => `questions/${id}`));
  const avoid = batch.length ? await recentQuotes(c.env) : [];
  const updated: { id: string; quote: unknown }[] = [];
  const failed: string[] = [];
  let error: unknown;
  for (const id of batch) {
    const q = docs.get(`questions/${id}`);
    if (!q || id < t || !lacks(q.data)) continue;
    try {
      const quote = await generateQuote(c.env, q.data.text, avoid);
      // unchanged since it was read: an edit made meanwhile (maybe with its own quote) wins
      await fs.commit([fs.set(q.path, { quote, updatedAt: now() }, { precondition: { updateTime: q.updateTime! } })]);
      avoid.unshift(quote.tr);
      updated.push({ id, quote });
    } catch (e) { error = e; failed.push(id); }
  }
  scan.ids.push(...failed);
  if (error && !updated.length) throw error;
  return c.json({ updated, remaining: scan.ids.length });
});
admin.post('/ai/translate', async (c) => {
  const b = await jsonBody(c);
  const text = str(b.text, 'text', { max: 2000 })!;
  const from = oneOf(b.from, LANGS, 'from', true);
  const to = oneOf(b.to, LANGS, 'to')!;
  return c.json({ text: await adminTranslate(c.env, text, from, to) });
});
export async function summarize(env: Env, qid: string) {
  const fs = fsOf(env);
  const [q, st] = await Promise.all([fs.get(`questions/${qid}`), readRaw(fs, qid)]);
  if (!q) throw new ApiError(404, 'NOT_FOUND', 'Question not found');
  const s = privacyStats(st ?? { total: 0 });
  const compact = {
    question: q.data.text, options: q.data.options, total: s.total ?? 0, byOption: s.byOption ?? {},
    byGender: s.byGender ?? {}, byAge: s.byAge ?? {}, countryCount: Object.keys(s.byCountry ?? {}).length,
  };
  // Aggregated stats only (no user comments) → may use Gemini when Anthropic isn't configured.
  const out = await adminAI(env, {
    json: true,
    system: 'You write short, neutral, engaging result summaries for a global daily-question app. No per-country breakdowns or rankings of countries; describe the global picture, gender and age trends only if each bucket total ≥ 5. 2-3 sentences. Reply ONLY JSON {"tr": string, "en": string}.',
    prompt: JSON.stringify(compact),
    maxTokens: 600,
  });
  let sum: { tr: string; en: string };
  try { sum = extractJson(out); } catch { throw new ApiError(502, 'AI_BAD_OUTPUT', 'AI returned invalid JSON'); }
  const aiSummary = { tr: String(sum.tr ?? ''), en: String(sum.en ?? '') };
  await fs.commit([fs.set(`questions/${qid}`, { aiSummary, updatedAt: now() }, { precondition: { exists: true } })]);
  return aiSummary;
}
admin.post('/ai/summary/:questionId', async (c) => c.json({ aiSummary: await summarize(c.env, dayParam(c.req.param('questionId'), 'questionId')) }));

/** A banned user's name leaves the questions they suggested, and their friend links stop working. */
async function afterBan(fs: Firestore, uid: string) {
  await fs.commitChunked(await clearSuggestedBy(fs, uid));
  await deleteFriendLinksOf(fs, uid);
}
// ---------- moderation ----------
admin.get('/moderation', async (c) => {
  const fs = fsOf(c.env);
  const [pending, reports] = await Promise.all([
    fs.query({ collection: 'answers', where: [['status', 'EQUAL', 'pending']], limit: 200 }),
    fs.query({ collection: 'reports', where: [['resolved', 'EQUAL', false]], limit: 300 }),
  ]);
  const pendingIds = new Set(pending.map((a) => a.id));
  // group open reports by answer (skip ones already listed as pending)
  const byAnswer = new Map<string, { reasons: string[]; count: number; createdAt: string }>();
  for (const r of reports) {
    const x = byAnswer.get(r.data.answerId) ?? { reasons: [] as string[], count: 0, createdAt: r.data.createdAt };
    x.count++; if (!x.reasons.includes(r.data.reason)) x.reasons.push(r.data.reason);
    byAnswer.set(r.data.answerId, x);
  }
  const ids = [...byAnswer.keys()].filter((id) => !pendingIds.has(id));
  const docs = await fs.getMany(ids.map((id) => `answers/${id}`));
  const answers = pending.map((a) => ({ ...publicAnswer(a), reportCount: byAnswer.get(a.id)?.count ?? 0 }));
  const reportList = ids.map((id) => {
    const a = docs.get(`answers/${id}`);
    const r = byAnswer.get(id)!;
    return { id, answerId: id, reason: r.reasons.join(', '), count: r.count, createdAt: r.createdAt, answer: a ? publicAnswer(a) : null };
  });
  return c.json({ answers, reports: reportList });
});
admin.post('/moderation/:answerId', async (c) => {
  const aid = checkId(c.req.param('answerId'), ANSWER_ID_RE, 'answerId');
  const action = oneOf((await jsonBody(c)).action, ['approve', 'hide', 'ban'] as const, 'action')!;
  const fs = fsOf(c.env);
  const a = await fs.get(`answers/${aid}`);
  if (!a) throw new ApiError(404, 'NOT_FOUND', 'Answer not found');
  // guest answers were given without agreeing to publication: they never enter public lists
  if (action === 'approve' && (!a.data.nickname || a.data.status === 'guest')) throw new ApiError(409, 'NO_NICKNAME', 'Guest answers cannot be made visible');
  const reports = await fs.query({ collection: 'reports', where: [['answerId', 'EQUAL', aid], ['resolved', 'EQUAL', false]], select: [], limit: 500 });
  const writes: Write[] = [
    fs.set(`answers/${aid}`, { status: action === 'approve' ? 'visible' : 'hidden' }),
    ...reports.map((r) => fs.set(r.path, { resolved: true })),
  ];
  if (action === 'ban') writes.push(fs.set(`users/${a.data.uid}`, { banned: true, updatedAt: now() }));
  await fs.commit(writes);
  if (action === 'ban') await afterBan(fs, a.data.uid);
  return c.json({ ok: true });
});

// ---------- answers (read-only list per question) ----------
// Equality filters + __name__ ordering, so no composite index is needed; ordered by document id, cursor pagination via `after`.
admin.get('/answers', async (c) => {
  const qid = dayParam(c.req.query('questionId'), 'questionId');
  const status = c.req.query('status');
  const optionId = c.req.query('optionId');
  const country = (c.req.query('country') || '').trim().toUpperCase();
  const where: [string, 'EQUAL' | 'GREATER_THAN', unknown][] = [['questionId', 'EQUAL', qid]];
  if (status) where.push(['status', 'EQUAL', oneOf(status, ADMIN_ANSWER_STATUSES, 'status', true)]);
  if (optionId) where.push(['optionId', 'EQUAL', oneOf(optionId, ADMIN_ANSWER_OPTIONS, 'optionId', true)]);
  if (country) {
    if (!/^[A-Z]{2}$/.test(country)) throw bad('INVALID_COUNTRY', 'country must be a 2-letter code');
    where.push(['country', 'EQUAL', country]);
  }
  const after = c.req.query('after');
  if (after) {
    checkId(after, ANSWER_ID_RE, 'after');
    if (!after.startsWith(qid + '_')) throw bad('INVALID_AFTER', 'after must belong to questionId');
    where.push(['__name__', 'GREATER_THAN', `answers/${after}`]);
  }
  // Cursor pagination (billing covers only returned docs); fetch one extra doc to know whether more exist.
  const docs = await fsOf(c.env).query({ collection: 'answers', where, orderBy: [['__name__', 'ASCENDING']], limit: ADMIN_ANSWER_PAGE + 1 });
  const page = docs.slice(0, ADMIN_ANSWER_PAGE);
  const hasMore = docs.length > ADMIN_ANSWER_PAGE;
  return c.json({ answers: page.map(adminAnswerRow), pageSize: ADMIN_ANSWER_PAGE, hasMore, next: hasMore ? page[page.length - 1].id : null });
});

// ---------- users ----------
admin.get('/users', async (c) => {
  const q = (c.req.query('q') || '').trim();
  const fs = fsOf(c.env);
  let docs;
  const offset = Math.max(0, Math.min(5000, parseInt(c.req.query('offset') || '0', 10) || 0));
  if (!q) docs = await fs.query({ collection: 'users', orderBy: [['createdAt', 'DESCENDING']], limit: 100, offset });
  else {
    const lower = q.toLowerCase();
    const [byNick, byId] = await Promise.all([
      fs.query({ collection: 'users', where: [['nicknameLower', 'GREATER_THAN_OR_EQUAL', lower], ['nicknameLower', 'LESS_THAN', lower + '']], orderBy: [['nicknameLower', 'ASCENDING']], limit: 30 }),
      /^[A-Za-z0-9]{20,128}$/.test(q) ? fs.get(`users/${q}`) : Promise.resolve(null),
    ]);
    docs = byId ? [byId, ...byNick.filter((d) => d.id !== byId.id)] : byNick;
  }
  return c.json({ users: docs.map((d) => publicUser(d.id, d.data)) });
});
admin.post('/users/:uid', async (c) => {
  const uid = checkId(c.req.param('uid'), UID_RE, 'uid');
  const action = oneOf((await jsonBody(c)).action, ['ban', 'unban'] as const, 'action')!;
  const fs = fsOf(c.env);
  await fs.commit([fs.set(`users/${uid}`, { banned: action === 'ban', updatedAt: now() }, { precondition: { exists: true } })]);
  if (action === 'ban') await afterBan(fs, uid);
  return c.json({ ok: true, banned: action === 'ban' });
});

// ---------- suggestions ----------
admin.get('/suggestions', async (c) => {
  const status = c.req.query('status');
  const docs = await fsOf(c.env).query({
    collection: 'suggestions',
    ...(status ? { where: [['status', 'EQUAL', status]] as any } : {}),
    orderBy: [['createdAt', 'DESCENDING']],
    limit: 200,
  });
  return c.json({ suggestions: docs.map((d) => ({ id: d.id, ...d.data })) });
});
admin.post('/suggestions/:id', async (c) => {
  const id = checkId(c.req.param('id'), DOC_ID_RE, 'id');
  const b = await jsonBody(c);
  const action = oneOf(b.action, ['approve', 'reject', 'schedule'] as const, 'action')!;
  const fs = fsOf(c.env);
  const s = await fs.get(`suggestions/${id}`);
  if (!s) throw new ApiError(404, 'NOT_FOUND', 'Suggestion not found');
  if (action === 'reject') { await fs.commit([fs.set(s.path, { status: 'rejected' })]); return c.json({ ok: true, status: 'rejected' }); }
  const date = b.date;
  if (action === 'approve' && !date) { await fs.commit([fs.set(s.path, { status: 'approved' })]); return c.json({ ok: true, status: 'approved' }); }
  if (!isDayId(date)) throw bad('INVALID_DATE', 'date must be YYYY-MM-DD');
  if (date < todayId()) throw bad('INVALID_DATE', 'date must not be in the past');
  if (await fs.get(`questions/${date}`)) throw new ApiError(409, 'EXISTS', 'A question already exists on this date');
  // Build a bilingual draft (AI), falling back to a text question with raw text.
  // Suggestion text is user-written → Anthropic only (never Gemini); without an Anthropic key keep the raw text.
  const anthropic = !!c.env.ANTHROPIC_API_KEY;
  let q: QuestionInput | undefined;
  if (anthropic) {
    try { q = (await generateDrafts(c.env, 1, undefined, s.data.text))[0]; } catch (e) { console.error('suggestion AI failed', (e as Error).message); }
  }
  if (!q) {
    let other = s.data.text;
    if (anthropic) try { other = await translate(c.env, s.data.text, s.data.lang, s.data.lang === 'en' ? 'tr' : 'en', smartModel(c.env)); } catch {}
    q = { text: s.data.lang === 'en' ? { tr: other, en: s.data.text } : { tr: s.data.text, en: other }, type: 'text', allowComment: true, category: 'Öneri', status: 'draft' };
  }
  // Name only with consent, and only the current nickname of an account that still exists and is not banned.
  const by = s.data.showName === true ? (await fs.get(`users/${s.data.uid}`))?.data : undefined;
  const suggestedBy: string | null = by?.nickname && !by.banned ? by.nickname : null;
  await fs.commit([
    fs.create(`questions/${date}`, { ...questionFields({ ...q, status: 'draft' }), suggestionId: id, suggestedBy, createdAt: now() }),
    fs.set(s.path, { status: 'used', questionId: date }),
  ]);
  return c.json({ ok: true, status: 'used', questionId: date, question: { id: date, ...q, status: 'draft', suggestedBy } });
});

// ---------- metrics ----------
admin.get('/metrics', async (c) => {
  const days = int(c.req.query('days'), 'days', { optional: true, min: 1, max: 365 }) ?? 30;
  const t = todayId();
  const fs = fsOf(c.env);
  const [docs, st, fn, lb] = await Promise.all([
    fs.query({ collection: 'metrics', where: [['__name__', 'GREATER_THAN_OR_EQUAL', `metrics/${addDays(t, -days)}`]], orderBy: [['__name__', 'ASCENDING']] }),
    readRaw(fs, t),
    fs.get(`funnel/${t}`),
    fs.get('leaderboards/current'),
  ]);
  const metrics = docs.map((d) => ({ date: d.id, id: d.id, ...d.data }));
  const today = st ?? { total: 0, byOption: {}, byCountry: {} };
  // live entry for today (cron writes yesterday's), so dashboard has today's KPIs
  const live = { answers: today.total ?? 0, dau: fn?.data.ev?.open ?? today.total ?? 0, countries: Object.keys(today.byCountry ?? {}).length, partial: true };
  const ti = metrics.findIndex((m) => m.date === t);
  if (ti < 0) metrics.push({ date: t, id: t, ...live } as any);
  else metrics[ti] = { ...metrics[ti], ...live };
  const topCountries = Object.entries((today.byCountry ?? {}) as Record<string, { total: number }>)
    .map(([country, v]) => ({ country, count: v.total ?? 0 }))
    .sort((a, b) => b.count - a.count).slice(0, 20);
  return c.json({ metrics, today, topCountries: topCountries.length ? topCountries : lb?.data.topCountries ?? [] });
});

// ---------- anonymous usage counters and client errors ----------
admin.get('/funnel', async (c) => {
  const days = int(c.req.query('days'), 'days', { optional: true, min: 1, max: 61 }) ?? 30;
  const docs = await fsOf(c.env).query({ collection: 'funnel', where: [['__name__', 'GREATER_THAN_OR_EQUAL', `funnel/${addDays(todayId(), 1 - days)}`]], orderBy: [['__name__', 'ASCENDING']] });
  return c.json({ days: docs.map(({ id, data: d }) => ({ day: id, ev: d.ev ?? {}, evp: { ios: d.evp?.ios ?? {}, android: d.evp?.android ?? {} }, age: d.age ?? {} })) });
});
admin.get('/client-errors', async (c) => {
  const docs = await fsOf(c.env).query({ collection: 'clientErrors', orderBy: [['lastAt', 'DESCENDING']], limit: 100 });
  return c.json({ errors: docs.map(({ id, data: d }) => ({
    id, version: d.version, platform: d.platform, message: d.message, stack: d.stack ?? '', screen: d.screen ?? '', fatal: d.fatal === true, count: d.count ?? 0, firstAt: d.firstAt, lastAt: d.lastAt,
  })) });
});

// ---------- notifications ----------
admin.get('/push-stats', async (c) => {
  const fs = fsOf(c.env);
  const [days, tokens] = await Promise.all([
    fs.query({ collection: 'pushStats', orderBy: [['day', 'DESCENDING']], limit: 14 }),
    fs.queryAll<any>({ collection: 'pushTokens' }),
  ]);
  return c.json({ days: days.map((d) => ({ day: d.data.day, slot1: d.data.slot1 ?? 0, slot2: d.data.slot2 ?? 0 })), tokens: tokens.length });
});
admin.get('/notifications', async (c) => {
  const docs = await fsOf(c.env).query({ collection: 'notifications', orderBy: [['scheduledAt', 'DESCENDING']], limit: 100 });
  return c.json({ notifications: docs.map((d) => ({ id: d.id, ...d.data })) });
});
admin.post('/notifications', async (c) => {
  const b = await jsonBody(c);
  const t = obj(b.title), bd = obj(b.body);
  const title = { tr: str(t.tr, 'title_tr', { max: 80 })!, en: str(t.en, 'title_en', { max: 80 })! };
  const nb = { tr: str(bd.tr, 'body_tr', { max: 200 })!, en: str(bd.en, 'body_en', { max: 200 })! };
  const target = oneOf(b.target ?? 'all', ['all', 'tr', 'en'] as const, 'target')!;
  let at = new Date();
  if (b.scheduledAt) {
    at = new Date(String(b.scheduledAt));
    if (isNaN(+at)) throw bad('INVALID_SCHEDULEDAT');
  }
  const immediate = at.getTime() <= Date.now() + 30_000;
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20);
  const fs = fsOf(c.env);
  const doc = { title, body: nb, target, scheduledAt: new Ts(at.toISOString()), sentCount: 0, status: immediate ? 'sending' : 'scheduled', createdAt: now() };
  await fs.commit([fs.create(`notifications/${id}`, doc)]);
  if (immediate) c.executionCtx.waitUntil(sendNotification(c.env, id, { title, body: nb, target }));
  return c.json({ notification: { id, ...doc, scheduledAt: at.toISOString(), createdAt: new Date().toISOString() } }, 201);
});

// ---------- config ----------
admin.get('/config', async (c) => c.json((await fsOf(c.env).get('config/app'))?.data ?? {}));
admin.put('/config', async (c) => {
  const b = await jsonBody(c);
  const out: Record<string, unknown> = {};
  for (const k of ['minVersion', 'latestVersion'] as const) if (b[k] !== undefined) {
    const v = str(b[k], k, { max: 20 })!;
    if (!/^\d+(\.\d+){0,3}$/.test(v)) throw bad('INVALID_' + k.toUpperCase(), 'Version like 1.2.3');
    out[k] = v;
  }
  for (const k of ['adsEnabled', 'rewardedSuggest', 'maintenance'] as const) if (b[k] !== undefined) {
    if (typeof b[k] !== 'boolean') throw bad('INVALID_' + k.toUpperCase());
    out[k] = b[k];
  }
  if (!Object.keys(out).length) throw bad('EMPTY_UPDATE');
  const fs = fsOf(c.env);
  await fs.commit([fs.set('config/app', { ...out, updatedAt: now() })]);
  return c.json((await fs.get('config/app'))!.data);
});

export default admin;
