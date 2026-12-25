import { beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ storage: {} as Record<string, string>, api: null as any, region: 'DE', resume: [] as ((s: string) => void)[] }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getAllKeys: async () => Object.keys(h.storage),
    multiGet: async (ks: string[]) => ks.map((k) => [k, h.storage[k] ?? null]),
    getItem: async (k: string) => h.storage[k] ?? null,
    setItem: async (k: string, v: string) => void (h.storage[k] = v),
    removeItem: async (k: string) => void delete h.storage[k],
  },
}));
vi.mock('react-native', () => ({ Platform: { OS: 'android' }, AppState: { addEventListener: (_: string, f: any) => (h.resume.push(f), { remove() {} }) } }));
vi.mock('expo-localization', () => ({ getLocales: () => [{ regionCode: h.region }] }));
vi.mock('@/lib/config', () => ({ APP_VERSION: '2.3.0' }));
vi.mock('@/lib/api', () => ({
  api: (...a: any[]) => h.api(...a),
  ApiError: class extends Error {
    constructor(public status: number) {
      super();
    }
  },
}));

const settle = () => vi.advanceTimersByTimeAsync(3000);
const sent = () => h.api.mock.calls.filter(([p]: any[]) => p === '/v1/events').flatMap(([, o]: any[]) => o.body.events.map((e: any) => e.name));
const reports = () => h.api.mock.calls.filter(([p]: any[]) => p === '/v1/client-error').map(([, o]: any[]) => o.body);
async function launch(storage: Record<string, string> = {}, region = 'DE') {
  Object.assign(h, { storage, region });
  vi.resetModules();
  return import('@/services/events');
}

beforeEach(() => {
  vi.stubGlobal('__DEV__', false);
  vi.useFakeTimers({ now: Date.parse('2026-12-25T12:00:00Z') });
  h.api = vi.fn(async () => null);
});

it('records, stores and sends nothing before the choice and after "no"', async () => {
  const e = await launch();
  e.startEvents();
  e.track('option_tap');
  await settle();
  expect(h.storage).toEqual({});
  await e.setUsage(false);
  e.track('option_tap');
  h.resume.forEach((f) => f('background'));
  await settle();
  expect(h.api).not.toHaveBeenCalled();
  expect(JSON.parse(h.storage['oq:events']).queue).toEqual([]);
});

it('after "yes" counts the first day once; switching off empties what waits', async () => {
  const e = await launch();
  await e.setUsage(true);
  e.track('open');
  await settle();
  expect(sent()).toEqual(['first_open', 'open']);
  h.api = vi.fn(async () => Promise.reject(new Error('offline')));
  e.track('option_tap');
  await settle();
  expect(JSON.parse(h.storage['oq:events']).queue).toHaveLength(1);
  await e.setUsage(false);
  h.api = vi.fn(async () => null);
  h.resume.forEach((f) => f('active'));
  await settle();
  expect(h.api).not.toHaveBeenCalled();
});

it('an update from 2.2.0 is never a first open and follows the region default', async () => {
  const tr = await launch({ 'oq:onboarded': '1' }, 'TR');
  tr.startEvents();
  await settle();
  expect(sent()).toEqual(['open']);
  h.api.mockClear();
  const de = await launch({ 'oq:onboarded': '1' }, 'DE');
  de.startEvents();
  await settle();
  expect(h.api).not.toHaveBeenCalled();
});

it('a fatal error is reported once, then goes to the previous handler; failing to report cannot loop', async () => {
  await launch({ 'oq:usage': '1', 'oq:events': '{"queue":[]}' });
  let handler: any;
  const previous = vi.fn();
  vi.stubGlobal('ErrorUtils', { getGlobalHandler: () => previous, setGlobalHandler: (f: any) => (handler = f) });
  const { installErrorHandler } = await import('@/services/errors');
  installErrorHandler();
  h.api = vi.fn(async () => {
    handler(new Error('while reporting'), true);
    throw new Error('offline');
  });
  handler(new Error('boom'), true);
  await settle();
  expect(reports()).toHaveLength(1);
  expect(previous.mock.calls.map(([e]) => e.message)).toEqual(['while reporting', 'boom']);
  // Kept for the next start, sent there and then forgotten.
  expect(JSON.parse(h.storage['oq:lastFatal']).message).toContain('boom');
  const stored = h.storage;
  await launch(stored);
  h.api = vi.fn(async () => null);
  (await import('@/services/errors')).installErrorHandler();
  await settle();
  expect(reports()).toHaveLength(1);
  expect(h.storage['oq:lastFatal']).toBeUndefined();
});
