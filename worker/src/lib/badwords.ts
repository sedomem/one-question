/**
 * Free, local profanity / abuse / contact-info filter (no network calls).
 * Runs before any AI moderation. Tuned for Turkish + English.
 *
 * Each token is normalized into three parallel forms:
 *  - strict: Turkish-locale lowercase, separators removed, leetspeak mapped, repeated letters collapsed.
 *            Turkish letters kept (so "piç" ≠ "pic", "göt" ≠ "got").
 *  - semi:   strict + ç→c ş→s ğ→g ü→u ö→o, but ı kept (so "sıkıntı"/"kısıktır" never look like "sik…").
 *  - full:   semi + ı→i (+ any other diacritics stripped).
 * Every root list says which form it is matched against; an allowlist of innocent words that
 * contain a bad root suppresses prefix/contains matches.
 */

export type FilterReason = 'profanity' | 'contact' | 'link';
export interface FilterResult { flagged: boolean; reason?: FilterReason }

// ---------------------------------------------------------------- normalization
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };
const FOLD: Record<string, string> = { ç: 'c', ş: 's', ğ: 'g', ü: 'u', ö: 'o', â: 'a', î: 'i', û: 'u' };

/** Turkish-aware lowercase: İ→i, I→ı. */
export function trLower(s: string): string {
  return s.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().normalize('NFC');
}
const collapse = (s: string) => s.replace(/(.)\1+/gu, '$1');
const toSemi = (s: string) =>
  s.replace(/[çşğüöâîû]/g, (ch) => FOLD[ch]!).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/i̇/g, 'i').normalize('NFC');
const toFull = (s: string) => toSemi(s).replace(/ı/g, 'i');

const SEP = "[\\s.\\-_*+|,/\\\\~'\"`^:;]";
const SEP_G = new RegExp(SEP, 'gu');
// sequences of single characters separated by separators/spaces: "s.i.k", "s i k", "o ç", "a-m-k"
const SINGLE_SEQ = new RegExp(String.raw`(?<![\p{L}\p{N}@$])(?:[\p{L}\p{N}@$]${SEP}+)+[\p{L}\p{N}@$](?![\p{L}\p{N}@$])`, 'gu');
// separators inside a word: "fu.ck", "or-os-pu", "a*q"
const INNER_SEP = /(?<=[\p{L}\p{N}@$])[.\-_*+|'`~^]+(?=[\p{L}\p{N}@$])/gu;
const HAS_LETTER = /\p{L}/u;

/** Word lists are matched with repeated letters collapsed, so a word that itself has a double letter must really be written with one. */
const DOUBLED = /(.)\1/u;
const withDoubles = (w: string) => new RegExp(toFull(trLower(w)).replace(/(.)\1*/gu, (m, ch) => (m.length > 1 ? `${ch}{${m.length},}` : `${ch}+`)), 'u');

interface Tok { strict: string; semi: string; full: string; rawFull: string }

/** Lowercase, join spaced-out letters, strip in-word separators, map leetspeak. Not collapsed. */
function rawTokens(text: string): string[] {
  const s = trLower(text).replace(SINGLE_SEQ, (m) => m.replace(SEP_G, ''));
  const out: string[] = [];
  for (let chunk of s.split(/\s+/)) {
    if (!chunk) continue;
    chunk = chunk.replace(INNER_SEP, '');
    if (HAS_LETTER.test(chunk)) chunk = chunk.replace(/[0134578@$]/g, (ch) => LEET[ch] ?? ch);
    for (const t of chunk.split(/[^\p{L}\p{N}]+/u)) if (t) out.push(t);
  }
  return out;
}

function tokenize(text: string): Tok[] {
  return rawTokens(text).map((r) => ({ strict: collapse(r), semi: collapse(toSemi(r)), full: collapse(toFull(r)), rawFull: toFull(r) }));
}

/** Fully normalized text (exported for tests/debugging). */
export function normalize(text: string): string {
  return tokenize(text).map((t) => t.full).join(' ');
}

// ---------------------------------------------------------------- word lists
// FULL form, whole token.
const FULL_EXACT = [
  // Turkish short forms / insults
  'amk', 'aq', 'amq', 'amg', 'mk', 'mq', 'oc', 'ananı', 'ananızı', 'bacını', 'avradını', 'bok', 'boku', 'boka', 'bokunu', 'boktan', 'bokum',
  'puşt', 'yarak', 'yarram', 'taşak', 'piçkurusu',
  // English
  'fuck', 'fck', 'fuk', 'fuq', 'fking', 'fkn', 'fcking', 'phuck', 'stfu', 'gtfo', 'kys', 'dick', 'dicks', 'prick', 'pricks', 'twat', 'twats',
  'wank', 'arse', 'arsehole', 'tits', 'titties', 'boobs', 'cunt', 'cunts', 'fag', 'fags', 'spic', 'spics', 'kike', 'kikes', 'chink', 'chinks',
  'gook', 'gooks', 'dyke', 'dykes', 'paki', 'pakis', 'tranny', 'trannies', 'slut', 'sluts', 'nude', 'xxx', 'milf', 'dildo', 'dildos', 'horny',
  'jizz', 'bastard', 'bastards', 'niga', 'nigas', 'nigaz',
];
// FULL form, token prefix (suffixes allowed).
const FULL_PREFIX = [
  // Turkish
  'amcik', 'amcig', 'aminako', 'aminakoy', 'aminakod', 'aminasok', 'orospu', 'orspu', 'orosbu', 'oruspu', 'orusbu', 'orosp', 'pezevenk', 'pezevng',
  'kahpe', 'kaltak', 'fahişe', 'kevaşe', 'sürtük', 'gavat', 'ibne', 'ipne', 'yavşak', 'şerefsiz', 'dürzü', 'godoş', 'kancık', 'yarrak',
  'yarağ', 'dalyarak', 'taşağ', 'taşşak', 'götlek', 'götoş', 'götveren', 'gavur', 'kerhane', 'gebersen', 'geberesice', 'gebertirim',
  'kendiniöldür', 'pedofil', 'porno', 'pornografi', 'mastürb', 'orgazm', 'onlyfans',
  // English
  'fuck', 'fucker', 'motherfuck', 'mothafuck', 'muthafuck', 'shit', 'bullshit', 'bitch', 'biatch', 'asshole', 'ashole', 'dumbass', 'jackass',
  'dickhead', 'dickwad', 'cocksuck', 'pussy', 'pussies', 'whore', 'slutty', 'douchebag', 'bollock', 'wanker', 'negro', 'wetback', 'towelhead',
  'raghead', 'sandnig', 'beaner', 'retard', 'blowjob', 'handjob', 'rimjob', 'bukkake', 'hentai', 'cumshot', 'creampie', 'gangbang',
  'deepthroat', 'killyourself', 'siegheil', 'heilhitler', 'whitepower', 'jewboy', 'pedophil', 'masturb', 'orgasm', 'porn', 'nudes', 'nudez',
];
// FULL form, anywhere inside a token (compounds like "anasınısikeyim", "fuckface").
const FULL_CONTAINS = [
  'orospu', 'pezevenk', 'aminakoy', 'aminakod', 'aminasok', 'amcik', 'fuck', 'motherfuck', 'bullshit', 'bitch', 'asshole',
  'cocksuck', 'whore', 'blowjob', 'kahpe', 'gotveren', 'killyourself',
];
// Like FULL_CONTAINS, but the double letter must be there: "yarak" is also the end of every "okuyarak", "duyarak", "başlayarak".
const DOUBLE_CONTAINS = ['yarrak'];
// Exactly these spellings are ordinary words although they collapse to a listed one ("book" → "bok"; "boook" still counts).
const ALLOW_EXACT = new Set(['book']);
// SEMI form ("ı" preserved): the "sik…" family, so "sıkıntı", "sıkıldım", "kısıktır" never match.
const SEMI_PREFIX = [
  'sikik', 'sikerim', 'sikeyim', 'sikiyim', 'sikicem', 'sikcem', 'sikecem', 'siktir', 'sikmek', 'sikim', 'sikin', 'sikem',
  'hasiktir', 'hassiktir', 'sikişme', 'sikişti',
];
const SEMI_CONTAINS = ['siktir', 'sikeyim', 'sikerim', 'sikiyim', 'ananisik', 'anasinisik', 'bacinisik', 'avradinisik', 'karinisik'];
// STRICT form (Turkish letters kept): words whose ASCII spelling is innocent ("pic", "got", "sikis").
const STRICT_EXACT = ['piç', 'piçler', 'piçin', 'piçi', 'piçe', 'göt', 'götü', 'götün', 'götünü', 'götüne', 'götler', 'götlük', 'sikini', 'sikimi', 'sikimin'];
const STRICT_PREFIX = ['piçkurusu', 'piçlik', 'sikiş', 'sikmiş', 'siktiğ'];

// Phrases on the joined FULL text (collapsed; tokens separated by one space).
const PHRASES: RegExp[] = [
  /\b(anan|anas|bacin|aban|avrad|karin|kizkardes)\w*\s(sik\w*|sok(ay|ar|im|tug)\w*|koy(ay|im|ar)\w*|kod(um|ug)\w*)/,
  /\bamina\s(koy|kod|sok)/,
  /\bsiktir\s?(git|ol)\b/,
  /\bkil+\s(yourself|yourselves|urself|ur\sself)/,
  /\bkendini\s(oldur|as)\b/,
  /\bheil\shitler\b/,
  /\bsieg\sheil\b/,
  /\bwhite\spower\b/,
  /\bson\sof\sa\sbitch/,
  /\bmother\s?fuck/,
  /\bpic\s?kurusu/,
];
// Phrases on the joined FULL text *before* collapsing (double letters matter: nigger≠Niger, faggot≠fagot).
const RAW_PHRASES: RegExp[] = [/\bn+i+g{2,}(e+r+|a+h?|u+h|a+z+|a+s+)/, /n+i+g{2,}e+r+/, /\bf+a+g{2,}(o+t|i+t)/];
// Roots checked on the glued text (all spaces removed): "oros pu", "pez evenk".
const GLUED = ['orospu', 'pezevenk', 'motherfuck', 'aminakoy', 'aminakod'];

// Innocent words that start with/contain a bad root (FULL form, token prefix). An allow entry only
// suppresses a root it is longer than (prefix roots) or contains (contains-roots).
const ALLOW_PREFIX = [
  // Turkish
  // ASCII spellings of "sıkıntı", "sıkınca", "sıkımlık", "sıkıyönetim"; coins "sikke"; weight class "siklet"
  'sikke', 'siklet', 'sikint', 'sikinca', 'sikimlik', 'sikiyonetim', 'gavurdag',
  // English
  'scunthorpe', 'shiitake', 'shitake', 'shitzu', 'dickens', 'dickinson', 'negroni', 'beanery', 'retardant', 'pussycat', 'pussywillow',
  'arsenal', 'arsenic', 'spicy', 'spice', 'pakistan', 'cocktail', 'cockpit',
];

const norm = (w: string, form: 'strict' | 'semi' | 'full') => {
  const r = rawTokens(w).join('');
  return form === 'strict' ? collapse(r) : form === 'semi' ? collapse(toSemi(r)) : collapse(toFull(r));
};
const uniq = <T>(a: T[]) => [...new Set(a)];
const FE = new Set(FULL_EXACT.filter((w) => !DOUBLED.test(w)).map((w) => norm(w, 'full')));
// "gook" must not match "gök", "boobs" not "Bob's", "xxx" not "x"
const FED = FULL_EXACT.filter((w) => DOUBLED.test(w)).map((w) => new RegExp(`^${withDoubles(w).source}$`, 'u'));
const DC = DOUBLE_CONTAINS.map(withDoubles);
const FP = uniq(FULL_PREFIX.map((w) => norm(w, 'full')));
const FC = uniq(FULL_CONTAINS.map((w) => norm(w, 'full')));
const SMP = uniq(SEMI_PREFIX.map((w) => norm(w, 'semi')));
const SMC = uniq(SEMI_CONTAINS.map((w) => norm(w, 'semi')));
const STE = new Set(STRICT_EXACT.map((w) => norm(w, 'strict')));
const STP = uniq(STRICT_PREFIX.map((w) => norm(w, 'strict')));
const AP = ALLOW_PREFIX.map((w) => norm(w, 'full'));
const GL = GLUED.map((w) => norm(w, 'full'));

/** Number of distinct bad roots/words (for docs/tests). */
export const ROOT_COUNT = new Set([...FE, ...FED, ...DC, ...FP, ...FC, ...SMP, ...SMC, ...STE, ...STP]).size;

const allowedPrefix = (full: string, root: string) => AP.some((a) => a.length > root.length && a.startsWith(root) && full.startsWith(a));
const allowedContains = (full: string, root: string) => AP.some((a) => a.includes(root) && full.startsWith(a));

function isBadToken(t: Tok): boolean {
  if (STE.has(t.strict) || (FE.has(t.full) && !ALLOW_EXACT.has(t.rawFull))) return true;
  if (FED.some((r) => r.test(t.rawFull)) || DC.some((r) => r.test(t.rawFull))) return true;
  if (STP.some((p) => t.strict.startsWith(p))) return true;
  if (SMP.some((p) => t.semi.startsWith(p) && !allowedPrefix(t.full, p))) return true;
  if (SMC.some((c) => t.semi.includes(c) && !allowedContains(t.full, c))) return true;
  if (FP.some((p) => t.full.startsWith(p) && !allowedPrefix(t.full, p))) return true;
  if (FC.some((c) => t.full.includes(c) && !allowedContains(t.full, c))) return true;
  return false;
}

// ---------------------------------------------------------------- contact / links
const URL_RE = /(?:\bhttps?:\/\/|\bwww\.)\S+/i;
const SHORT_URL_RE = /\b(?:t\.me|bit\.ly|wa\.me|discord\.gg|tinyurl\.com|goo\.gl|linktr\.ee|instagram\.com|tiktok\.com|onlyfans\.com)\b/i;
const DOMAIN_RE = /\b[a-z0-9][a-z0-9-]{1,62}\.(?:com|net|org|io|xyz|info|biz|ly|gg|link|site|online|shop|store|club|ru|tr|vip|bet|casino)\b/i;
const EMAIL_RE = /[a-z0-9._%+-]+\s?(?:@|\(at\)|\[at\])\s?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
const HANDLE_RE = /(?:^|[\s(])@[a-z0-9_.]{3,30}/i;
const PHONE_CANDIDATE = /\+?\d[\d\s\-().]{8,}\d/g;

function hasPhone(text: string): boolean {
  for (const m of text.match(PHONE_CANDIDATE) ?? []) {
    const digits = m.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) continue;
    const s = m.trim();
    if (/^\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?$/.test(s)) continue; // 1.000.000.000 — an amount
    if (/^\d{4}\s*[-–]\s*\d{4}$/.test(s)) continue; // year range
    return true;
  }
  return false;
}

/** URLs → 'link'; emails, @handles, phone numbers → 'contact'. */
export function checkContact(text: string): FilterReason | undefined {
  const t = toFull(trLower(text));
  if (EMAIL_RE.test(t)) return 'contact'; // before domains: "a@gmail.com" is contact info, not a link
  if (URL_RE.test(t) || SHORT_URL_RE.test(t) || DOMAIN_RE.test(t)) return 'link';
  if (HANDLE_RE.test(t) || hasPhone(t)) return 'contact';
  return undefined;
}

// ---------------------------------------------------------------- public API
export function checkText(text: string): FilterResult {
  if (!text || !text.trim()) return { flagged: false };
  const c = checkContact(text);
  if (c) return { flagged: true, reason: c };
  const toks = tokenize(text);
  const P = { flagged: true, reason: 'profanity' } as const;
  if (toks.some(isBadToken)) return P;
  if (PHRASES.some((r) => r.test(toks.map((t) => t.full).join(' ')))) return P;
  if (RAW_PHRASES.some((r) => r.test(toks.map((t) => t.rawFull).join(' ')))) return P;
  const glued = toks.map((t) => t.full).join('');
  if (GL.some((r) => glued.includes(r))) return P;
  return { flagged: false };
}
