import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mount } from './render';

const h = vi.hoisted(() => {
  const seen: Record<string, any> = {};
  return {
    seen,
    /** Records the props of a mocked component; `seen[name]` is undefined while it is not on screen. */
    stub: (name: string) => (props: any) => ((seen[name] = props), props.children ?? null),
    appState: new Set<(s: string) => void>(),
    push: null as any,
    api: null as any,
    today: null as any,
    stats: null as any,
    ensureGuest: null as any,
    focused: true,
    auth: {} as any,
    render: () => {},
    pending: undefined as string | undefined,
    saved: null as any,
  };
});

vi.mock('react-native', () => ({
  AccessibilityInfo: { announceForAccessibility() {} },
  AppState: { addEventListener: (_: string, f: any) => (h.appState.add(f), { remove: () => h.appState.delete(f) }) },
  RefreshControl: () => null,
  ScrollView: (p: any) => p.children,
  View: (p: any) => p.children ?? null,
}));
vi.mock('react-native-reanimated', () => ({ useReducedMotion: () => false }));
vi.mock('react-native-safe-area-context', () => ({ SafeAreaView: (p: any) => p.children }));
vi.mock('expo-router', () => ({ router: { push: (...a: any[]) => h.push(...a) }, useIsFocused: () => h.focused }));
vi.mock('expo-haptics', () => ({ notificationAsync: async () => {}, NotificationFeedbackType: {} }));
vi.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
vi.mock('@/theme', () => ({ space: (n: number) => n, useTheme: () => ({ colors: {} }) }));
const text = vi.hoisted(() => new Proxy({}, { get: () => new Proxy({}, { get: (_, k) => String(k) }) }) as any);
vi.mock('@/i18n', () => ({ useI18n: () => ({ d: text, lang: 'tr', f: (s: string) => s, loc: (v: any) => v.tr, errorText: (e: any) => e.code }) }));
vi.mock('@/lib/api', () => {
  class ApiError extends Error {
    constructor(public status: number, public code: string) {
      super(code);
    }
  }
  return { api: (...a: any[]) => h.api(...a), ApiError, isApiError: (e: any, c: string) => e.code === c };
});
vi.mock('@/auth/AuthProvider', async () => {
  const { useState } = await import('react');
  return {
    useAuth: () => {
      const [, tick] = useState(0);
      h.render = () => tick((n) => n + 1);
      const setMe = (m: any) => ((h.auth.me = typeof m === 'function' ? m(h.auth.me) : m), h.render());
      return { ...h.auth, setMe, ensureGuest: h.ensureGuest, refreshMe: h.auth.refreshMe, confirmAge() {} };
    },
  };
});
vi.mock('@/hooks/data', () => ({ fetchToday: () => h.today(), fetchStats: () => h.stats() }));
vi.mock('@/hooks/useAiConsent', () => ({ useAiConsent: () => ({ ensure: async () => true, dialog: null }) }));
vi.mock('@/hooks/useScreenReader', () => ({ useScreenReader: () => false }));
vi.mock('@/services/events', () => ({ track() {} }));
vi.mock('@/services/widget', () => ({ updateWidget() {} }));
vi.mock('@/services/pendingAnswer', () => ({
  getPendingAnswer: async () => h.pending,
  savePendingAnswer: (...a: any[]) => h.saved(...a),
  clearPendingAnswer: async () => {},
}));
vi.mock('@/components/AnswerForm', () => ({ AnswerForm: h.stub('form') }));
vi.mock('@/components/Results', () => ({ Results: h.stub('results') }));
vi.mock('@/components/UndoBar', () => ({ UndoBar: h.stub('undo') }));
vi.mock('@/components/LocationCards', () => ({ CountryNeeded: h.stub('country'), AddCityCard: () => null, CountryLine: () => null }));
vi.mock('@/components/AnswersSection', () => ({ AnswersSection: () => null }));
vi.mock('@/components/friends/FriendResultsCard', () => ({ FriendResultsCard: () => null }));
vi.mock('@/components/friends/FriendGuessCard', () => ({ FriendGuessCard: () => null }));
vi.mock('@/components/GuestTeaser', () => ({ GuestTeaser: h.stub('teaser') }));
vi.mock('@/components/LegalConsent', () => ({ LegalConsent: h.stub('legal') }));
vi.mock('@/components/Logo', () => ({ Logo: () => null }));
vi.mock('@/components/NextQuestionCard', () => ({ NextQuestionCard: () => null }));
vi.mock('@/components/PushCard', () => ({ PushCard: () => null }));
vi.mock('@/components/QuestionCard', () => ({ QuestionCard: () => null, Countdown: () => null }));
vi.mock('@/components/QuoteCard', () => ({ QuoteCard: () => null }));
vi.mock('@/components/SignInGate', () => ({ CommentsGate: () => null }));
vi.mock('@/components/SignUpCard', () => ({ SignUpCard: () => null }));
vi.mock('@/components/StreakRescueCard', () => ({ StreakRescueCard: () => null }));
vi.mock('@/components/ui', () => ({ Button: h.stub('button'), Card: () => null, SkeletonCard: () => null, StateView: () => null, Txt: () => null }));

const { ApiError } = await import('@/lib/api');
const { default: Today } = await import('@/app/(tabs)/index');

const D1 = '2026-12-25';
const D2 = '2026-12-26';
const question = (id: string, type = 'choice') => ({ id, type, text: { tr: id }, options: [{ id: 'a', tr: 'A' }, { id: 'b', tr: 'B' }] });
const guest = { uid: 'g', guest: true, nickname: '', answeredToday: false };
const stats = { total: 1, byOption: { a: 1 } };
const ok = (id = D1) => ({ answer: { questionId: id, optionId: 'a' }, stats, user: { uid: 'g', guest: true, streak: 1 } });
const posts = () => h.api.mock.calls.filter(([p]: any[]) => p === '/v1/answers').map(([, o]: any[]) => o.body);
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** Re-reads what is on screen now. */
const screen = async () => {
  for (const k of Object.keys(h.seen)) delete h.seen[k];
  await act(async () => h.render());
  return h.seen;
};
const tap = (id: string) => act(async () => h.seen.form.onPick(id, true));

let unmount = async () => {};
beforeEach(async () => {
  vi.useFakeTimers({ now: Date.parse(`${D1}T12:00:00Z`) });
  h.focused = true;
  h.pending = undefined;
  h.auth = { user: null, me: null, isMember: false, isAnonymous: false, ageOk: false, refreshMe: vi.fn(async () => null) };
  h.ensureGuest = vi.fn(async () => (Object.assign(h.auth, { user: {}, isAnonymous: true, me: h.auth.me ?? guest }), h.render(), true));
  h.push = vi.fn();
  h.saved = vi.fn(async () => {});
  h.api = vi.fn(async () => ok());
  h.stats = vi.fn(async () => stats);
  h.today = vi.fn(async () => ({ question: question(D1), stats, teaser: [] }));
  unmount = await mount(createElement(Today));
  await wait(0);
});
afterEach(async () => {
  await unmount();
  vi.useRealTimers();
});

describe('first tap', () => {
  it('sends once after the undo window, with the 13+ confirmation, and opens the reveal', async () => {
    expect(h.seen.legal).toBeDefined();
    await tap('a');
    await tap('a');
    await wait(2400);
    expect(posts()).toEqual([]);
    await wait(200);
    expect(posts()).toEqual([{ questionId: D1, optionId: 'a', ageConfirmed: true, lang: 'tr' }]);
    const s = await screen();
    expect(s.form).toBeUndefined();
    expect(s.undo).toBeUndefined();
    expect(s.results.animate).toBe(true);
  });
  it('undo sends nothing; another option restarts the window', async () => {
    await tap('a');
    await act(async () => h.seen.undo.onUndo());
    await wait(5000);
    expect(posts()).toEqual([]);
    await tap('a');
    await wait(2000);
    await tap('b');
    await wait(2000);
    expect(posts()).toEqual([]);
    await wait(600);
    expect(posts().map((p: any) => p.optionId)).toEqual(['b']);
  });
  it('going to the background sends at once and only once', async () => {
    await tap('a');
    await act(async () => h.appState.forEach((f) => f('background')));
    await wait(5000);
    expect(posts()).toHaveLength(1);
  });
  it('leaving the tab during the window: sent, but no reveal is played out of sight', async () => {
    await tap('a');
    h.focused = false;
    await wait(3000);
    expect((await screen()).results.animate).toBe(false);
  });
  it('a slow guest session delays the request; a tap meanwhile does not start a second one', async () => {
    let open = () => {};
    const quick = h.ensureGuest;
    const slow = new Promise<void>((r) => (open = r)).then(quick);
    h.ensureGuest = vi.fn(() => slow);
    await act(async () => h.render());
    await tap('a');
    await wait(8000);
    expect(posts()).toEqual([]);
    await tap('b');
    await act(async () => open());
    await wait(5000);
    expect(posts().map((p: any) => p.optionId)).toEqual(['a']);
  });
});

describe('refusals', () => {
  it('no guest session: the choice is remembered and sign-in opens', async () => {
    h.ensureGuest = vi.fn(async () => false);
    await act(async () => h.render());
    await tap('a');
    await wait(3000);
    expect(h.saved).toHaveBeenCalledWith(D1, 'a');
    expect(h.push).toHaveBeenCalledWith('/sign-in');
    expect(posts()).toEqual([]);
  });
  it('connection lost while sending: the choice stays and can be sent again', async () => {
    h.api.mockRejectedValueOnce(new ApiError(0, 'NETWORK', ''));
    await tap('a');
    await wait(3000);
    const s = await screen();
    expect(s.form).toMatchObject({ optionId: 'a', error: 'NETWORK', submitting: false });
    await act(async () => s.form.onSubmit({ optionId: 'a' }));
    expect(posts()).toHaveLength(2);
    expect((await screen()).results).toBeDefined();
  });
  it('unknown country: asks for it, then sends the same answer', async () => {
    h.api.mockRejectedValueOnce(new ApiError(403, 'LOCATION_REQUIRED', ''));
    await tap('a');
    await wait(3000);
    await act(async () => h.seen.country.onSaved());
    expect(posts().map((p: any) => p.optionId)).toEqual(['a', 'a']);
    const s = await screen();
    expect(s.country).toBeUndefined();
    expect(s.results).toBeDefined();
  });
  it('guest limit: offers sign-in and keeps the choice for it', async () => {
    h.api.mockRejectedValueOnce(new ApiError(429, 'GUEST_LIMIT', ''));
    await tap('a');
    await wait(3000);
    await act(async () => h.seen.button.onPress());
    expect(h.saved).toHaveBeenCalledWith(D1, 'a');
    expect(h.push).toHaveBeenCalledWith('/sign-in');
  });
});

describe('a new day', () => {
  const midnight = () => {
    vi.setSystemTime(Date.parse(`${D2}T00:00:01Z`));
    h.today = vi.fn(async () => ({ question: question(D2), stats, teaser: [] }));
  };
  it('a running undo window is dropped with the old question', async () => {
    await wait(14_000);
    await tap('a');
    midnight();
    await wait(1500); // the day check; React applies the cancel when act ends
    await wait(3500);
    expect(posts()).toEqual([]);
    expect((await screen()).form).toMatchObject({ question: { id: D2 }, optionId: undefined, waiting: false });
  });
  it('refused as closed: the new question starts clean, and what is chosen there survives the day check', async () => {
    h.api.mockRejectedValueOnce(new ApiError(400, 'QUESTION_CLOSED', ''));
    await tap('a');
    midnight();
    await wait(3000);
    expect((await screen()).form).toMatchObject({ question: { id: D2 }, optionId: undefined, error: 'QUESTION_CLOSED' });
    h.api = vi.fn(async () => ok(D2));
    await tap('b');
    await wait(20_000);
    expect(posts().map((p: any) => p.questionId)).toEqual([D2]);
    expect((await screen()).results.question.id).toBe(D2);
  });
  it('answered on the new question before the day check runs: results stay on screen', async () => {
    await unmount();
    vi.setSystemTime(Date.parse(`${D1}T23:59:58Z`));
    h.today = vi.fn(async () => ({ question: question(D2), stats, teaser: [] })); // the phone's clock is a little behind
    unmount = await mount(createElement(Today));
    h.api = vi.fn(async () => ok(D2));
    await tap('a');
    await wait(3000);
    await wait(30_000);
    expect((await screen()).results?.question.id).toBe(D2);
  });
});
