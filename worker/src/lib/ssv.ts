import type { Env } from '../env';
import { b64ToBytes, derToRawEcdsa, parseSsvQuery } from './crypto';

const KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
let mem: { keys: Record<string, string>; exp: number } | null = null;
// Forced refetch (unknown key_id) is attacker-triggerable: at most once per 5 min per isolate.
const REFETCH_MS = 5 * 60_000;
let lastForced = 0;

async function loadKeys(env: Env, force: boolean): Promise<Record<string, string>> {
  const now = Date.now();
  if (!force && mem && mem.exp > now) return mem.keys;
  if (force) {
    if (now - lastForced < REFETCH_MS) return mem?.keys ?? {};
    lastForced = now;
  }
  if (!force) {
    const kv = await env.OQ_KV.get<{ keys: Record<string, string>; exp: number }>('admob:keys', 'json');
    if (kv && kv.exp > now) return (mem = kv).keys;
  }
  const res = await fetch(KEYS_URL);
  if (!res.ok) throw new Error('verifier keys fetch failed ' + res.status);
  const j = (await res.json()) as { keys: { keyId: number | string; base64: string }[] };
  const keys: Record<string, string> = {};
  for (const k of j.keys) keys[String(k.keyId)] = k.base64;
  const prev = mem?.keys;
  mem = { keys, exp: now + 24 * 3600 * 1000 };
  if (!force || JSON.stringify(keys) !== JSON.stringify(prev)) await env.OQ_KV.put('admob:keys', JSON.stringify(mem), { expirationTtl: 24 * 3600 });
  return keys;
}

/** Verifies an AdMob SSV callback query string. Returns params when valid. */
export async function verifySsv(env: Env, rawQuery: string): Promise<URLSearchParams> {
  const { message, signature, keyId, params } = parseSsvQuery(rawQuery);
  let keys = await loadKeys(env, false);
  if (!keys[keyId]) keys = await loadKeys(env, true);
  const spki = keys[keyId];
  if (!spki) throw new Error('unknown key_id ' + keyId);
  const key = await crypto.subtle.importKey('spki', b64ToBytes(spki), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const raw = derToRawEcdsa(b64ToBytes(signature));
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, raw, new TextEncoder().encode(message));
  if (!ok) throw new Error('bad signature');
  return params;
}
