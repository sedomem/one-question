/** TEMPORARY STUB (M3 branch only): M1's services/events.ts replaces this file at merge. */
export type EventName =
  | 'first_open' | 'open' | 'onboarding_done' | 'option_tap' | 'answer_guest' | 'answer_member' | 'reveal_view'
  | 'signup_view' | 'signup_done' | 'share_open' | 'share_done' | 'friend_link_created' | 'friend_link_opened'
  | 'friend_guess' | 'persona_view' | 'persona_share' | 'push_prompt' | 'push_granted' | 'widget_open';

export function track(_name: EventName, _opts?: { age?: number }): void {}
