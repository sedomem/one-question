import { describe, expect, it } from 'vitest';

import { ageInDays, BATCH_MAX, dropStale, type EventsState, hasLegacyData, initState, QUEUE_MAX, record, shouldRetry, toPayload } from '../src/lib/eventsLogic';
import { defaultUsage, initialUsage } from '../src/lib/usageLogic';

const D = '2026-12-25';
const empty: EventsState = { firstDay: D, sent: {}, queue: [] };

describe('new or existing install', () => {
  it('a clean install is new, ignoring the Firebase storage probe', () => {
    expect(initState(null, ['__sak'], D)).toEqual({ state: empty, isNew: true });
  });
  it('people updating from 2.2.0 are not new and have no age', () => {
    expect(hasLegacyData(['oq:onboarded'])).toBe(true);
    expect(hasLegacyData(['firebase:authUser:key:[DEFAULT]'])).toBe(true);
    const r = initState(null, ['oq:lang'], D);
    expect(r.isNew).toBe(false);
    expect(toPayload(record(r.state, 'open', D)!.queue)).toEqual([{ name: 'open' }]);
  });
  it('later starts and corrupt data are not new', () => {
    expect(initState(JSON.stringify(empty), [], '2026-12-26')).toEqual({ state: empty, isNew: false });
    expect(initState('{oops', [], D).isNew).toBe(false);
    expect(initState('null', [], D).isNew).toBe(false);
  });
});

describe('usage consent', () => {
  it('defaults: on in Türkiye/US, off in EEA, UK, CH and unknown regions', () => {
    expect([defaultUsage('TR'), defaultUsage('US')]).toEqual([true, true]);
    for (const r of ['DE', 'fr', 'GB', 'CH', 'NO', 'IS', null, undefined, '']) expect(defaultUsage(r)).toBe(false);
  });
  it('a new install is undecided; a saved choice always wins', () => {
    expect(initialUsage(null, true, 'TR')).toBeNull();
    expect(initialUsage(null, false, 'TR')).toBe(true);
    expect(initialUsage(null, false, 'DE')).toBe(false);
    expect(initialUsage('0', false, 'TR')).toBe(false);
    expect(initialUsage('1', true, 'DE')).toBe(true);
  });
});

describe('record', () => {
  it('counts once per UTC day', () => {
    const a = record(empty, 'option_tap', D)!;
    expect(record(a, 'option_tap', D)).toBeNull();
    expect(record(a, 'option_tap', '2026-12-26')).not.toBeNull();
  });
  it('lets share_ and friend_ events repeat', () => {
    expect(record(record(empty, 'share_done', D)!, 'share_done', D)!.queue).toHaveLength(2);
    expect(record(record(empty, 'friend_guess', D)!, 'friend_guess', D)).not.toBeNull();
  });
  it('sends the age with open', () => {
    expect(record(empty, 'open', '2026-12-26')!.queue[0].age).toBe(1);
    expect(ageInDays('2024-01-01', D)).toBe(400);
    expect(ageInDays('2027-01-01', D)).toBe(0);
    expect(ageInDays(null, D)).toBeUndefined();
  });
  it('keeps the newest events when the queue is full', () => {
    let s = empty;
    for (let i = 0; i < QUEUE_MAX + 7; i++) s = record(s, 'share_open', D, i)!;
    expect(s.queue).toHaveLength(QUEUE_MAX);
    expect(s.queue[QUEUE_MAX - 1].age).toBe(QUEUE_MAX + 6);
  });
});

it('drops only opens of earlier days and never sends the day', () => {
  const q = record(record(empty, 'open', '2026-12-24')!, 'signup_done', '2026-12-24')!.queue;
  expect(toPayload(dropStale(q, D))).toEqual([{ name: 'signup_done' }]);
  expect(BATCH_MAX).toBeLessThanOrEqual(20);
});

it('retries only temporary problems', () => {
  expect([0, 429, 500, 503].every(shouldRetry)).toBe(true);
  expect([400, 404, 413].some(shouldRetry)).toBe(false);
});
