/** Screen a tapped notification should open; null leaves the app where it was. */
export function pushTarget(data: unknown): '/' | null {
  const type = (data as { type?: unknown } | null | undefined)?.type;
  // friend_guess: FriendGuessCard on Today reloads when that screen gets focus.
  return type === 'daily' || type === 'friend_guess' ? '/' : null;
}
