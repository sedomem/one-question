import { expect, it, vi } from 'vitest';

import { shareInFlight } from '../src/lib/inFlight';

it('shares a running request, but not across users, new answers or after it ended', async () => {
  const load = vi.fn(async (uid: string) => ({ uid }));
  const get = shareInFlight(load);
  const [a, b] = await Promise.all([get('u1', '6|x'), get('u1', '6|x')]);
  expect(a).toBe(b);
  expect(load).toHaveBeenCalledTimes(1);
  await Promise.all([get('u1', '6|x'), get('u1', '7|y'), get('u2', '7|y')]);
  expect(load).toHaveBeenCalledTimes(4);
});

it('a failure reaches every caller and is not remembered', async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue('ok');
  const get = shareInFlight(load);
  const both = await Promise.allSettled([get('u1', 1), get('u1', 1)]);
  expect(both.map((r) => r.status)).toEqual(['rejected', 'rejected']);
  await expect(get('u1', 1)).resolves.toBe('ok');
});
