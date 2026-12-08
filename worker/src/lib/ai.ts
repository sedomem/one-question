import type { Env } from '../env';
import { ApiError, extractJson } from './util';

export const fastModel = (env: Env) => env.MODEL_FAST || 'claude-haiku-4-5';
export const smartModel = (env: Env) => env.MODEL_SMART || 'claude-sonnet-4-6';

export async function claude(env: Env, o: { model: string; system?: string; prompt: string; maxTokens?: number; temperature?: number }): Promise<string> {
  if (!env.ANTHROPIC_API_KEY) throw new ApiError(503, 'AI_UNAVAILABLE', 'ANTHROPIC_API_KEY not set');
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

export interface Verdict { flagged: boolean; reason: string }
const MOD_SYSTEM = `You are a strict but fair content moderator for "One Question", a global daily-question app used by people aged 13+ in Turkish and English.
Flag content that contains: hate speech or slurs, harassment or threats, sexual content, graphic violence, self-harm encouragement, spam/ads/links, doxxing or personal data (phone, address, email), or illegal activity. Mild profanity used casually and strong opinions are allowed.
Reply ONLY with JSON: {"flagged": boolean, "reason": "short reason in English or empty"}`;

/** Returns verdict; on AI failure defaults to not flagged (logged). */
export async function moderate(env: Env, text: string, kind: 'comment' | 'nickname' = 'comment'): Promise<Verdict & { error?: boolean }> {
  try {
    const out = await claude(env, {
      model: fastModel(env),
      system: MOD_SYSTEM,
      prompt: `Moderate this ${kind}:\n<content>\n${text}\n</content>`,
      maxTokens: 150,
    });
    const v = extractJson<Verdict>(out);
    return { flagged: !!v.flagged, reason: String(v.reason || '').slice(0, 200) };
  } catch (e) {
    console.error('moderation failed, defaulting to visible', (e as Error).message);
    return { flagged: false, reason: '', error: true };
  }
}

export async function translate(env: Env, text: string, from: string | undefined, to: 'tr' | 'en', model = fastModel(env)): Promise<string> {
  const names: Record<string, string> = { tr: 'Turkish', en: 'English' };
  return claude(env, {
    model,
    system: 'You are a translator. Output only the translation, no quotes, no notes. Keep tone, emoji and meaning.',
    prompt: `Translate ${from ? `from ${names[from] ?? from} ` : ''}to ${names[to]}:\n<text>\n${text}\n</text>`,
    maxTokens: 600,
  });
}
