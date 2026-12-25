import { expect, it } from 'vitest';

import { buildReport, createLimiter, MAX_PER_SESSION, scrub } from '../src/lib/errorsLogic';

it('masks personal data and secrets', () => {
  const out = scrub(
    'mail ali.veli@example.com.tr uid aB3dE5gH7jK9mN1pQ3sT5vW7xY9z jwt eyJhbGciOi.eyJzdWIi.c2ln Bearer abc123 ' +
      'ExponentPushToken[xyz-1] https://x.test/a?token=1&b=2 /Application/6F9619FF-8B86-D011-B42D-00CF4FC964FF/main.jsbundle tel 905551234567',
  );
  for (const s of ['ali.veli', 'aB3dE5', 'eyJ', 'abc123', 'xyz-1', 'token=1', '6F9619FF', '9055512']) expect(out).not.toContain(s);
  expect(out).toContain('main.jsbundle');
});

it('keeps function names readable', () => {
  const s = 'at commitPassiveUnmountEffectsInsideOfDeletedTree_begin (index.android.bundle:1:234567)';
  expect(scrub(s)).toBe(s);
});

it('respects the size limits and accepts anything thrown', () => {
  const r = buildReport({ name: 'TypeError', message: 'x '.repeat(500), stack: 'at f\n'.repeat(5000) }, true, 's/'.repeat(80));
  expect(r.message.length).toBeLessThanOrEqual(300);
  expect(r.stack.length).toBeLessThanOrEqual(2000);
  expect(r.screen.length).toBeLessThanOrEqual(60);
  expect(buildReport(undefined, false, '').message).toBe('undefined');
  expect(buildReport('boom', false, '').message).toBe('boom');
});

it('limits reports per session', () => {
  const allow = createLimiter();
  expect(allow('a')).toBe(true);
  expect(allow('a')).toBe(false);
  for (let i = 1; i < MAX_PER_SESSION; i++) expect(allow(`e${i}`)).toBe(true);
  expect(allow('one more')).toBe(false);
});
