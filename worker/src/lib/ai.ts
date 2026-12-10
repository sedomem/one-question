import type { Env } from '../env';
import { ApiError, extractJson } from './util';
import { checkText } from './badwords';

export const fastModel = (env: Env) => env.MODEL_FAST || 'claude-haiku-4-5';
export const smartModel = (env: Env) => env.MODEL_SMART || 'claude-sonnet-4-6';
export const geminiModel = (env: Env) => env.GEMINI_MODEL || 'gemini-3.8-flash';

export const aiDisabled = () => new ApiError(503, 'AI_DISABLED', 'No AI provider configured');

export async function claude(env: Env, o: { model: string; system?: string; prompt: string; maxTokens?: number; temperature?: number }): Promise<string> {
  if (!env.ANTHROPIC_API_KEY) throw aiDisabled();
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: o.model,
      max_tokens: o.maxTokens ?? 1024,
      ...(o.system ? { system: o.system } : {}),
      ...(o.temperature !== undefined ? { temperature: o.temperature } : {}),
      messages: [{ role: 'user', content: o.prompt }],
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    console.error('anthropic error', res.status, t.slice(0, 300));
    throw new ApiError(502, 'AI_ERROR', `Anthropic ${res.status}`);
  }
  const j = (await res.json()) as { content: { type: string; text?: string }[] };
  return j.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
}

/** Gemini generateContent (REST). Only ever used for admin features — never with user comments/nicknames. */
export async function gemini(env: Env, o: { system?: string; prompt: string; maxTokens?: number; temperature?: number; json?: boolean }): Promise<string> {
  if (!env.GEMINI_API_KEY) throw aiDisabled();
  // Free-tier models are often overloaded (503/429): try the configured model, then lighter fallbacks.
  const models = [...new Set([geminiModel(env), 'gemini-flash-latest', 'gemini-flash-lite-latest'])];
  let lastStatus = 0;
  for (const model of models) {
    // Gemini 3+ counts thinking tokens against maxOutputTokens: keep thinking low and leave headroom.
    const thinking = /^gemini-(3|4)/.test(model) ? { thinkingConfig: { thinkingLevel: 'low' } } : {};
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': env.GEMINI_API_KEY, 'content-type': 'application/json' },
        signal: AbortSignal.timeout(25_000),
        body: JSON.stringify({
          ...(o.system ? { systemInstruction: { parts: [{ text: o.system }] } } : {}),
          contents: [{ role: 'user', parts: [{ text: o.prompt }] }],
          generationConfig: {
            maxOutputTokens: (o.maxTokens ?? 1024) + 2048,
            ...(o.temperature !== undefined ? { temperature: o.temperature } : {}),
            ...(o.json ? { responseMimeType: 'application/json' } : {}),
            ...thinking,
          },
        }),
      });
    } catch (e) {
      console.error('gemini fetch failed', model, String(e));
      lastStatus = 504;
      continue;
    }
    if (!res.ok) {
      const t = await res.text();
      console.error('gemini error', model, res.status, t.slice(0, 300));
      lastStatus = res.status;
      if ([404, 429, 500, 502, 503, 504].includes(res.status)) continue;
      throw new ApiError(502, 'AI_ERROR', `Gemini ${res.status}`);
    }
    const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
    const text = (j.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought && p.text).map((p) => p.text).join('').trim();
    if (text) return text;
    lastStatus = 502;
  }
  throw new ApiError(503, 'AI_BUSY', `Gemini unavailable (${lastStatus}), try again shortly`);
}

export type AdminProvider = 'anthropic' | 'gemini';
/** Admin-only AI features: Anthropic if configured, else Gemini, else null. */
export function adminProvider(env: Env): AdminProvider | null {
  if (env.ANTHROPIC_API_KEY) return 'anthropic';
  if (env.GEMINI_API_KEY) return 'gemini';
  return null;
}

/** Text generation for ADMIN features (question drafts, question translation, stats summary). Throws 503 AI_DISABLED when no provider. */
export async function adminAI(env: Env, o: { tier?: 'fast' | 'smart'; system?: string; prompt: string; maxTokens?: number; json?: boolean }): Promise<string> {
  const p = adminProvider(env);
  if (p === 'anthropic') return claude(env, { model: o.tier === 'fast' ? fastModel(env) : smartModel(env), system: o.system, prompt: o.prompt, maxTokens: o.maxTokens });
  if (p === 'gemini') return gemini(env, { system: o.system, prompt: o.prompt, maxTokens: o.maxTokens, json: o.json });
  throw aiDisabled();
}

export interface Verdict { flagged: boolean; reason: string }
const MOD_SYSTEM = `You are a strict but fair content moderator for "One Question", a global daily-question app used by people aged 13+ in Turkish and English.
Flag content that contains: hate speech or slurs, harassment or threats, sexual content, graphic violence, self-harm encouragement, spam/ads/links, doxxing or personal data (phone, address, email), or illegal activity. Mild profanity used casually and strong opinions are allowed.
Reply ONLY with JSON: {"flagged": boolean, "reason": "short reason in English or empty"}`;

/**
 * Moderates user text: local word filter first (free), then Claude if ANTHROPIC_API_KEY is set.
 * Never throws; never sends user text to Gemini. On AI failure/unparseable reply fails closed (flagged → pending review).
 */
export async function moderate(env: Env, text: string, kind: 'comment' | 'nickname' | 'suggestion' = 'comment'): Promise<Verdict & { error?: boolean; source?: 'local' | 'ai' | 'none' }> {
  const local = checkText(text);
  if (local.flagged) return { flagged: true, reason: `local:${local.reason}`, source: 'local' };
  if (!env.ANTHROPIC_API_KEY) return { flagged: false, reason: '', source: 'none' };
  try {
    const out = await claude(env, {
      model: fastModel(env),
      system: MOD_SYSTEM,
      prompt: `Moderate this ${kind}:\n<content>\n${text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}\n</content>`,
      maxTokens: 150,
    });
    const v = extractJson<Verdict>(out);
    if (!v || typeof v !== 'object' || typeof v.flagged !== 'boolean') throw new Error('unparseable moderation reply');
    return { flagged: v.flagged, reason: String(v.reason || '').slice(0, 200), source: 'ai' };
  } catch (e) {
    console.error('moderation failed, failing closed', (e as Error).message);
    return { flagged: true, reason: 'moderation_unavailable', error: true, source: 'ai' };
  }
}

const TRANSLATE_SYSTEM = 'You are a translator. Output only the translation, no quotes, no notes. Keep tone, emoji and meaning.';
const LANG_NAMES: Record<string, string> = { tr: 'Turkish', en: 'English' };
const translatePrompt = (text: string, from: string | undefined, to: 'tr' | 'en') =>
  `Translate ${from ? `from ${LANG_NAMES[from] ?? from} ` : ''}to ${LANG_NAMES[to]}:\n<text>\n${text}\n</text>`;

/** Translates USER content (answer comments). Anthropic only; throws 503 AI_DISABLED without a key. */
export async function translate(env: Env, text: string, from: string | undefined, to: 'tr' | 'en', model = fastModel(env)): Promise<string> {
  return claude(env, { model, system: TRANSLATE_SYSTEM, prompt: translatePrompt(text, from, to), maxTokens: 600 });
}

/** Translates ADMIN content (question text, approved suggestions): Anthropic → Gemini → 503 AI_DISABLED. */
export async function adminTranslate(env: Env, text: string, from: string | undefined, to: 'tr' | 'en'): Promise<string> {
  return adminAI(env, { tier: 'smart', system: TRANSLATE_SYSTEM, prompt: translatePrompt(text, from, to), maxTokens: 600 });
}
