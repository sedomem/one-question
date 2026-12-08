import type { Env } from '../env';
import type { Firestore } from './firestore';
import { chunk } from './util';

export interface PushMsg { uid: string; to: string; title: string; body: string; data?: Record<string, unknown> }

/** Sends via Expo Push API in batches of 100; deletes DeviceNotRegistered tokens. Returns sent (ok tickets) count. */
export async function sendPush(env: Env, fs: Firestore, msgs: PushMsg[]): Promise<number> {
  let ok = 0;
  const dead: string[] = [];
  for (const batch of chunk(msgs, 100)) {
    try {
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          ...(env.EXPO_ACCESS_TOKEN ? { authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}` } : {}),
        },
        body: JSON.stringify(batch.map((m) => ({ to: m.to, title: m.title, body: m.body, sound: 'default', data: m.data ?? {} }))),
      });
      if (!res.ok) { console.error('expo push http', res.status, (await res.text()).slice(0, 200)); continue; }
      const j = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
      (j.data ?? []).forEach((t, i) => {
        if (t.status === 'ok') ok++;
        else if (t.details?.error === 'DeviceNotRegistered') dead.push(batch[i].uid);
      });
    } catch (e) {
      console.error('expo push failed', (e as Error).message);
    }
  }
  if (dead.length) await fs.commitChunked([...new Set(dead)].map((uid) => fs.del(`pushTokens/${uid}`)));
  return ok;
}
