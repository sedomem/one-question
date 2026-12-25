// Whole-app harness: real routes and cron on MemFs. Tokens are "uid" (member session) or "anon:uid" (guest session).
import { vi } from 'vitest';
export { deletedAuth } from './google';
import type { Env } from '../../src/env';
import { dayId, addDays } from '../../src/lib/util';
import { MemFs, MemKv } from './memfs';

export const today = dayId();
export const yesterday = addDays(today, -1);
export const choice = (over: Record<string, unknown> = {}) => ({
  status: 'live', type: 'choice', allowComment: true, text: { tr: 'Soru?', en: 'Question?' },
  options: [{ id: 'a', tr: 'A', en: 'A' }, { id: 'b', tr: 'B', en: 'B' }], ...over,
});
export const member = (over: Record<string, unknown> = {}) => ({
  nickname: 'Elif', nicknameLower: 'elif', lang: 'tr', country: 'TR', city: 'Ankara', countrySource: 'gps', gender: 'female', birthYear: 1995,
  streak: 0, bestStreak: 0, lastAnswerDate: null, freezes: 0, suggestCredits: 1, totalAnswers: 0, totalLikesReceived: 0, createdAt: new Date('2026-12-01T00:00:00Z'), ...over,
});

export function harness(app: { request: any }) {
  const db = new MemFs();
  const kv = new MemKv();
  const env = { FIREBASE_PROJECT_ID: 'p', API_ORIGIN: 'https://api.test', OQ_KV: kv, FIREBASE_SA_JSON: '{}', ADMIN_EMAIL: 'a@b.c' } as unknown as Env;
  const waits: Promise<unknown>[] = [];
  vi.stubGlobal('fetch', db.fetch);
  const call = async (method: string, path: string, o: { as?: string; body?: unknown; country?: string; ip?: string } = {}) => {
    const req = new Request('https://api.test' + path, {
      method,
      headers: { ...(o.as ? { authorization: `Bearer ${o.as}` } : {}), 'content-type': 'application/json', 'cf-connecting-ip': o.ip ?? '1.2.3.4' },
      ...(o.body !== undefined ? { body: JSON.stringify(o.body) } : {}),
    });
    if (o.country) Object.defineProperty(req, 'cf', { value: { country: o.country } });
    const res: Response = await app.request(req, undefined, env, { waitUntil: (p: Promise<unknown>) => void waits.push(p), passThroughOnException() {} });
    await Promise.all(waits);
    const t = await res.text();
    const json = t ? JSON.parse(t) : null;
    return { status: res.status, json, code: json?.error?.code as string | undefined };
  };
  return { db, kv, env, call };
}
