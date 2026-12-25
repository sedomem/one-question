// Limits for endpoints that anyone can call without an account (or with a free guest session).
import type { Context } from 'hono';
import type { AppEnv } from '../env';
import { ipBucket } from './guest';
import { dayId } from './util';

/**
 * Requests per network and day. RL_PUBLIC alone (30 a minute) still allows 43,000 a day, more than the whole free Firestore quota.
 * Kept in memory, so per isolate and only approximate, but free: no KV or Firestore operation.
 */
const PER_DAY = { events: 500, error: 100, friend: 2000, locman: 100, push: 200 } as const;
export type PublicPrefix = keyof typeof PER_DAY;
let day = '';
const used = new Map<string, number>();

/** True when this network has to wait. */
export async function publicLimited(c: Context<AppEnv>, prefix: PublicPrefix): Promise<boolean> {
  const ip = c.req.header('cf-connecting-ip');
  if (!ip) return false;
  const key = `${prefix}:${ipBucket(ip)}`; // IPv6 per /64: its owner could use a new address for every request
  const today = dayId();
  if (day !== today || used.size > 20_000) { used.clear(); day = today; }
  const n = (used.get(key) ?? 0) + 1;
  used.set(key, n);
  if (n > PER_DAY[prefix]) return true;
  return !!c.env.RL_PUBLIC && !(await c.env.RL_PUBLIC.limit({ key })).success;
}
