import type { Context, Next } from 'hono';
import type { AppEnv, Env } from '../env';
import { Firestore } from './firestore';
import { verifyIdToken } from './google';
import { ApiError, dayId } from './util';
import { Ts } from './fsvalue';

const fsCache = new WeakMap<Env, Firestore>();
export const fsOf = (env: Env) => {
  let f = fsCache.get(env);
  if (!f) fsCache.set(env, (f = new Firestore(env)));
  return f;
};

export async function requireAuth(c: Context<AppEnv>, next: Next) {
  const h = c.req.header('authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (!m) throw new ApiError(401, 'UNAUTHENTICATED', 'Missing bearer token');
  c.set('user', await verifyIdToken(c.env, m[1].trim()));
  await next();
}
/** Stable error for actions that need a real account with a profile. */
export const profileRequired = () => new ApiError(403, 'PROFILE_REQUIRED', 'Complete your profile first');

const adminCache = new Map<string, number>(); // uid → expiry ms
export async function isAdmin(env: Env, uid: string): Promise<boolean> {
  const exp = adminCache.get(uid);
  if (exp && exp > Date.now()) return true;
  const d = await fsOf(env).get(`admins/${uid}`);
  if (d) adminCache.set(uid, Date.now() + 60_000);
  return !!d;
}
export async function requireAdmin(c: Context<AppEnv>, next: Next) {
  if (!(await isAdmin(c.env, c.get('user').uid))) throw new ApiError(403, 'FORBIDDEN', 'Admin only');
  await next();
}

export const now = () => Ts.now();
export const todayId = () => dayId();
export const answerId = (qid: string, uid: string) => `${qid}_${uid}`;

/** Minimal ban record kept after a banned user deletes their account (privacy policy §6): `bans/{sha256(lower(email))}`. */
export async function banKey(email: string | undefined | null): Promise<string | null> {
  if (!email) return null;
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()));
  return `bans/${[...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export function publicUser(id: string, u: Record<string, any> | undefined | null) {
  if (!u) return null;
  return { uid: id, ...u, profileComplete: !!u.nickname };
}
export const publicAnswer = (d: { id: string; data: Record<string, any> }): Record<string, any> & { id: string } => ({ id: d.id, ...d.data });

export function pickLang<T extends { tr?: string; en?: string }>(o: T | undefined, lang: string): string {
  if (!o) return '';
  return (lang === 'en' ? o.en || o.tr : o.tr || o.en) || '';
}
