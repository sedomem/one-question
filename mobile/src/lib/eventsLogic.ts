/** Pure rules behind services/events.ts (no React Native imports so they can be unit-tested). */
export const EVENT_NAMES = [
  'first_open', 'open', 'onboarding_done', 'option_tap', 'answer_guest', 'answer_member', 'reveal_view', 'signup_view', 'signup_done',
  'share_open', 'share_done', 'friend_link_created', 'friend_link_opened', 'friend_guess', 'persona_view', 'persona_share',
  'push_prompt', 'push_granted', 'widget_open',
] as const;
export type EventName = (typeof EVENT_NAMES)[number];

export const QUEUE_MAX = 50;
export const BATCH_MAX = 20;
const AGE_MAX = 400;

export interface QueuedEvent {
  name: EventName;
  /** UTC day it happened; never sent. */
  day: string;
  age?: number;
}

export interface EventsState {
  /** UTC day of the first open; null for people who used a version without events (their age is unknown). */
  firstDay: string | null;
  /** Last UTC day each once-a-day event was recorded. */
  sent: Partial<Record<EventName, string>>;
  queue: QueuedEvent[];
}

/** Keys only a previous version could have written. Firebase's own `__sak` probe is not one of them. */
export const hasLegacyData = (keys: readonly string[]) => keys.some((k) => /^(oq:|firebase:authUser)/.test(k));

export function initState(raw: string | null, otherKeys: readonly string[], today: string): { state: EventsState; isNew: boolean } {
  if (raw) {
    try {
      const v = JSON.parse(raw) as Partial<EventsState>;
      if (v && typeof v === 'object' && Array.isArray(v.queue)) {
        return { state: { firstDay: v.firstDay ?? null, sent: v.sent ?? {}, queue: v.queue }, isNew: false };
      }
    } catch {
      /* corrupt: treat as an existing user below */
    }
    return { state: { firstDay: null, sent: {}, queue: [] }, isNew: false };
  }
  const isNew = !hasLegacyData(otherKeys);
  return { state: { firstDay: isNew ? today : null, sent: {}, queue: [] }, isNew };
}

const repeatable = (n: EventName) => n.startsWith('friend_') || n.startsWith('share_');

export function ageInDays(firstDay: string | null, today: string): number | undefined {
  if (!firstDay) return undefined;
  const d = Math.round((Date.parse(today) - Date.parse(firstDay)) / 86400000);
  return Number.isFinite(d) ? Math.min(AGE_MAX, Math.max(0, d)) : undefined;
}

/** Returns the next state, or null when the event was already counted today. */
export function record(s: EventsState, name: EventName, today: string, age?: number): EventsState | null {
  if (!repeatable(name) && s.sent[name] === today) return null;
  const a = age ?? (name === 'open' ? ageInDays(s.firstDay, today) : undefined);
  const ev: QueuedEvent = { name, day: today, ...(a === undefined ? {} : { age: a }) };
  return {
    ...s,
    sent: repeatable(name) ? s.sent : { ...s.sent, [name]: today },
    queue: [...s.queue, ev].slice(-QUEUE_MAX),
  };
}

/** The server counts on arrival day, so an `open` left over from another day would inflate today's users: drop it. */
export const dropStale = (q: QueuedEvent[], today: string) => q.filter((e) => e.name !== 'open' || e.day === today);

export const toPayload = (q: QueuedEvent[]) => q.map(({ name, age }) => (age === undefined ? { name } : { name, age }));

/** Keep the batch only for problems that can go away (offline, server trouble, rate limit). */
export const shouldRetry = (status: number) => status === 0 || status === 429 || status >= 500;
