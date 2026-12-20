// Pure helpers (no Workers APIs) — unit tested.

export class ApiError extends Error {
  constructor(public status: number, public code: string, message?: string) {
    super(message ?? code);
  }
}
export const bad = (code: string, message?: string) => new ApiError(400, code, message);

// ---------- dates (UTC question days) ----------
export const dayId = (d: Date = new Date()): string => d.toISOString().slice(0, 10);
export const addDays = (id: string, n: number): string => {
  const d = new Date(id + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return dayId(d);
};
export const isDayId = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && dayId(new Date(s + 'T00:00:00Z')) === s;

// ---------- age ----------
export const AGE_GROUPS = ['13-17', '18-24', '25-34', '35-44', '45-54', '55+'] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];
export function ageFromBirthYear(birthYear: number, now: Date = new Date()): number {
  return now.getUTCFullYear() - birthYear;
}
export function ageGroup(birthYear: number | undefined | null, now: Date = new Date()): AgeGroup | undefined {
  if (birthYear == null || !Number.isFinite(birthYear)) return undefined;
  const a = ageFromBirthYear(birthYear, now);
  if (a < 13) return undefined;
  if (a <= 17) return '13-17';
  if (a <= 24) return '18-24';
  if (a <= 34) return '25-34';
  if (a <= 44) return '35-44';
  if (a <= 54) return '45-54';
  return '55+';
}

// ---------- streak ----------
export interface StreakState { streak: number; bestStreak: number; lastAnswerDate?: string | null; freezes: number }
export interface StreakResult extends StreakState { freezeUsed: boolean }
/** yesterday → +1; gap of exactly 1 missed day & freezes>0 → consume freeze, +1; same day → unchanged; else 1 */
export function computeStreak(s: StreakState, today: string): StreakResult {
  const streak = s.streak || 0, freezes = s.freezes || 0, best = s.bestStreak || 0;
  const last = s.lastAnswerDate || null;
  let next = 1, f = freezes, used = false;
  if (last === today) next = Math.max(streak, 1);
  else if (last === addDays(today, -1)) next = streak + 1;
  else if (last === addDays(today, -2) && freezes > 0 && streak > 0) { next = streak + 1; f = freezes - 1; used = true; }
  return { streak: next, bestStreak: Math.max(best, next), lastAnswerDate: today, freezes: f, freezeUsed: used };
}
/** Streak as displayed now (0 if broken and not rescuable by a freeze). */
export function liveStreak(s: StreakState, today: string): number {
  const last = s.lastAnswerDate;
  if (!last) return 0;
  if (last === today || last === addDays(today, -1)) return s.streak || 0;
  if (last === addDays(today, -2) && (s.freezes || 0) > 0) return s.streak || 0;
  return 0;
}

// ---------- stats map keys ----------
/** Firestore map key sanitizer: strips '.', '/', backticks, backslashes, control chars; no `__x__`; ≤100 chars. */
export function sanitizeKey(raw: unknown, fallback = 'Unknown'): string {
  let s = String(raw ?? '')
    .normalize('NFC')
    .replace(/[./`\\\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  if (/^__.*__$/.test(s)) s = s.replace(/^_+|_+$/g, '');
  return s || fallback;
}
export const cityKey = (country: string, city: string) => `${sanitizeKey(country, 'XX')}|${sanitizeKey(city)}`;

/** Firestore field path segment quoting (backticks for anything not a simple identifier). */
export function quoteSegment(seg: string): string {
  if (/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(seg)) return seg;
  return '`' + seg.replace(/\\/g, '\\\\').replace(/`/g, '\\`') + '`';
}
export const fieldPath = (...segs: string[]) => segs.map(quoteSegment).join('.');

/** Field paths to increment for one answer (sign=+1 add, -1 remove). */
export interface AnswerDims { optionId?: string | null; country: string; city?: string | null; gender?: string | null; ageGroup?: string | null }
export function statIncrements(a: AnswerDims): string[] {
  const opt = a.optionId && /^[a-d]$/.test(a.optionId) ? a.optionId : null;
  const out: string[] = ['total'];
  if (opt) out.push(fieldPath('byOption', opt));
  const bucket = (map: string, key: string) => {
    out.push(fieldPath(map, key, 'total'));
    if (opt) out.push(fieldPath(map, key, opt));
  };
  const cc = sanitizeKey(a.country, 'XX').toUpperCase();
  bucket('byCountry', cc);
  if (a.city) bucket('byCity', cityKey(cc, a.city));
  if (a.gender) bucket('byGender', sanitizeKey(a.gender));
  if (a.ageGroup) bucket('byAge', sanitizeKey(a.ageGroup));
  return out;
}

/** Privacy threshold (CONTRACT): city stats only when city total ≥ 5; gender/age buckets only when ≥ 5. */
export const PRIVACY_MIN = 5;
/** Copy of a stats doc with byCity/byGender/byAge buckets below PRIVACY_MIN removed. */
export function privacyStats<T extends Record<string, any>>(s: T): T {
  const out: Record<string, any> = { ...s };
  for (const k of ['byCity', 'byGender', 'byAge']) {
    if (out[k] && typeof out[k] === 'object')
      out[k] = Object.fromEntries(Object.entries<any>(out[k]).filter(([, v]) => (v?.total ?? 0) >= PRIVACY_MIN));
  }
  return out as T;
}

// ---------- validation ----------
export const GENDERS = ['female', 'male', 'other', 'na'] as const;
export const LANGS = ['tr', 'en'] as const;
export const REPORT_REASONS = ['spam', 'hate', 'sexual', 'harassment', 'other'] as const;
export const NICK_RE = /^[\p{L}\p{N}_.]{3,20}$/u;

/** Document-id formats (validated before use in Firestore paths). uid = Firebase Auth uid; answerId = `${YYYY-MM-DD}_${uid}`. */
export const UID_RE = /^[A-Za-z0-9_-]{1,128}$/;
export const DOC_ID_RE = UID_RE;
export const ANSWER_ID_RE = /^\d{4}-\d{2}-\d{2}_[A-Za-z0-9_-]{1,128}$/;
export function checkId(v: unknown, re: RegExp, name: string): string {
  if (typeof v !== 'string' || !re.test(v)) throw bad('INVALID_' + name.toUpperCase(), `Invalid ${name}`);
  return v;
}
export function dayParam(v: unknown, name = 'id'): string {
  if (!isDayId(v)) throw bad('INVALID_' + name.toUpperCase(), `${name} must be YYYY-MM-DD`);
  return v;
}

export function obj(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('INVALID_BODY', 'JSON object expected');
  return body as Record<string, unknown>;
}
export function str(v: unknown, name: string, o: { min?: number; max?: number; optional?: boolean; trim?: boolean } = {}): string | undefined {
  if (v === undefined || v === null || v === '') {
    if (o.optional) return undefined;
    throw bad('INVALID_' + name.toUpperCase(), `${name} is required`);
  }
  if (typeof v !== 'string') throw bad('INVALID_' + name.toUpperCase(), `${name} must be a string`);
  const s = o.trim === false ? v : v.trim();
  const len = [...s].length;
  if (o.min !== undefined && len < o.min) throw bad('INVALID_' + name.toUpperCase(), `${name} must be at least ${o.min} chars`);
  if (o.max !== undefined && len > o.max) throw bad('INVALID_' + name.toUpperCase(), `${name} must be at most ${o.max} chars`);
  return s;
}
export function oneOf<T extends string>(v: unknown, allowed: readonly T[], name: string, optional = false): T | undefined {
  if ((v === undefined || v === null || v === '') && optional) return undefined;
  if (typeof v !== 'string' || !allowed.includes(v as T)) throw bad('INVALID_' + name.toUpperCase(), `${name} must be one of ${allowed.join(', ')}`);
  return v as T;
}
export function int(v: unknown, name: string, o: { min?: number; max?: number; optional?: boolean } = {}): number | undefined {
  if ((v === undefined || v === null || v === '') && o.optional) return undefined;
  const n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isInteger(n)) throw bad('INVALID_' + name.toUpperCase(), `${name} must be an integer`);
  if ((o.min !== undefined && n < o.min) || (o.max !== undefined && n > o.max)) throw bad('INVALID_' + name.toUpperCase(), `${name} out of range`);
  return n;
}
export function num(v: unknown, name: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw bad('INVALID_' + name.toUpperCase(), `${name} must be a number in [${min}, ${max}]`);
  return v;
}

export interface ProfileInput { nickname: string; lang: 'tr' | 'en'; gender?: string; birthYear?: number; ageGroup?: AgeGroup }
export function validateProfile(body: unknown, now = new Date()): ProfileInput {
  const b = obj(body);
  const nickname = str(b.nickname, 'nickname')!;
  if (!NICK_RE.test(nickname)) throw bad('INVALID_NICKNAME', 'Nickname must be 3-20 letters, digits, _ or .');
  const lang = oneOf(b.lang, LANGS, 'lang')!;
  const gender = oneOf(b.gender, GENDERS, 'gender', true);
  const birthYear = int(b.birthYear, 'birthYear', { optional: true, min: 1900, max: now.getUTCFullYear() });
  if (b.ageConfirmed !== true) throw bad('AGE_CONFIRMATION_REQUIRED', 'You must confirm you are 13 or older');
  if (birthYear !== undefined && ageFromBirthYear(birthYear, now) < 13) throw new ApiError(400, 'UNDERAGE', 'You must be 13 or older');
  return { nickname, lang, gender, birthYear, ageGroup: ageGroup(birthYear, now) };
}

export interface QuestionInput {
  text: { tr: string; en: string }; type: 'choice' | 'text'; options?: { id: string; tr: string; en: string }[];
  allowComment: boolean; category: string; status: 'draft' | 'scheduled' | 'live' | 'archived';
  sponsor?: { name: string; url: string; logoUrl: string };
  /** Günün Sözü: optional, bilingual, original (no author attribution). Shown in the app only when approved. */
  quote?: DailyQuote;
}
export interface DailyQuote { tr: string; en: string; approved: boolean; type: 'original' }
export const QUOTE_MAX = 160;
/** Parses an optional `quote` field. Empty/partial → undefined (question still valid without a quote). */
export function parseQuote(v: unknown, approvedDefault = false): DailyQuote | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const q = v as Record<string, unknown>;
  const tr = str(q.tr, 'quote_tr', { optional: true, max: QUOTE_MAX });
  const en = str(q.en, 'quote_en', { optional: true, max: QUOTE_MAX });
  if (!tr || !en) return undefined;
  return { tr, en, approved: q.approved === undefined ? approvedDefault : q.approved === true, type: 'original' };
}
/** Public view of a stored quote: only approved, complete quotes leave the server. Old docs without `quote` → null. */
export function publicQuote(v: unknown): { tr: string; en: string } | null {
  if (!v || typeof v !== 'object') return null;
  const q = v as Record<string, unknown>;
  return q.approved === true && typeof q.tr === 'string' && q.tr && typeof q.en === 'string' && q.en ? { tr: q.tr, en: q.en } : null;
}
export function validateQuestion(body: unknown, statusDefault: QuestionInput['status'] = 'draft'): QuestionInput {
  const b = obj(body);
  const t = obj(b.text);
  const text = { tr: str(t.tr, 'text_tr', { max: 300 })!, en: str(t.en, 'text_en', { max: 300 })! };
  const type = oneOf(b.type ?? 'choice', ['choice', 'text'] as const, 'type')!;
  let options: QuestionInput['options'];
  if (type === 'choice') {
    if (!Array.isArray(b.options) || b.options.length < 2 || b.options.length > 4) throw bad('INVALID_OPTIONS', 'Choice questions need 2-4 options');
    options = b.options.map((o, i) => {
      const x = obj(o);
      return { id: 'abcd'[i], tr: str(x.tr, 'option_tr', { max: 80 })!, en: str(x.en, 'option_en', { max: 80 })! };
    });
  }
  const status = oneOf(b.status ?? statusDefault, ['draft', 'scheduled', 'live', 'archived'] as const, 'status')!;
  let sponsor: QuestionInput['sponsor'];
  if (b.sponsor && typeof b.sponsor === 'object') {
    const s = b.sponsor as Record<string, unknown>;
    const name = str(s.name, 'sponsor_name', { optional: true, max: 80 });
    if (name) sponsor = { name, url: str(s.url, 'sponsor_url', { optional: true, max: 500 }) ?? '', logoUrl: str(s.logoUrl, 'sponsor_logo', { optional: true, max: 500 }) ?? '' };
  }
  return {
    text, type, options, status, sponsor, quote: parseQuote(b.quote),
    allowComment: b.allowComment === undefined ? true : !!b.allowComment,
    category: str(b.category, 'category', { optional: true, max: 60 }) ?? '',
  };
}

export interface ImportItem { id: string; q: QuestionInput }
export interface ImportError { index: number; id?: string; code: string; message: string }
export const IMPORT_MAX = 400;
/** Validates POST /admin/questions/import {questions:[{id|date, ...question}], overwrite?}. All-or-nothing: returns errors instead of throwing per item. */
export function parseImport(body: unknown): { items: ImportItem[]; overwrite: boolean; errors: ImportError[] } {
  const b = obj(body);
  if (!Array.isArray(b.questions) || !b.questions.length) throw bad('INVALID_QUESTIONS', 'questions must be a non-empty array');
  if (b.questions.length > IMPORT_MAX) throw bad('TOO_MANY', `At most ${IMPORT_MAX} questions per import`);
  if (b.overwrite !== undefined && typeof b.overwrite !== 'boolean') throw bad('INVALID_OVERWRITE', 'overwrite must be boolean');
  const items: ImportItem[] = [];
  const errors: ImportError[] = [];
  const seen = new Set<string>();
  b.questions.forEach((raw, index) => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const id = r.id ?? r.date;
    if (!isDayId(id)) return void errors.push({ index, code: 'INVALID_ID', message: 'id/date must be YYYY-MM-DD' });
    if (seen.has(id)) return void errors.push({ index, id, code: 'DUPLICATE_DATE', message: 'Date appears more than once' });
    seen.add(id);
    try { items.push({ id, q: validateQuestion(r) }); } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      errors.push({ index, id, code: e.code, message: e.message });
    }
  });
  return { items, overwrite: b.overwrite === true, errors };
}

/** Parses a request's JSON body as an object; 400 INVALID_JSON / INVALID_BODY otherwise. */
export async function jsonBody(c: { req: { json: () => Promise<unknown> } }): Promise<Record<string, unknown>> {
  try { return obj(await c.req.json()); } catch (e) { if (e instanceof ApiError) throw e; throw bad('INVALID_JSON', 'Body must be JSON'); }
}

/** Max writes per Firestore commit used by route handlers (API limit 500). */
export const WRITE_BATCH = 400;
export function chunk<T>(a: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  return out;
}

/** Extract first JSON object/array from an LLM reply. */
export function extractJson<T = unknown>(text: string): T {
  const s = text.replace(/```(?:json)?/g, '');
  const starts = [s.indexOf('{'), s.indexOf('[')].filter((i) => i >= 0);
  if (!starts.length) throw new Error('no JSON in reply');
  const start = Math.min(...starts);
  const end = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  return JSON.parse(s.slice(start, end + 1)) as T;
}

/** Local hour/minute in an IANA tz (falls back to UTC on bad tz). */
export function localTime(tz: string | undefined, now: Date = new Date()): { hour: number; minute: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz || 'UTC', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now);
    const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    return { hour: g('hour') % 24, minute: g('minute') };
  } catch {
    return { hour: now.getUTCHours(), minute: now.getUTCMinutes() };
  }
}
