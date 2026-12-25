import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

export const UNDO_MS = 2500;

/** Holds a value for a short undo window, then sends it once. Leaving the app sends it at once: the choice was made. */
export function useDelayedSend<T extends object>(send: (v: T) => void) {
  const [pending, setPending] = useState<T | null>(null);
  const latest = useRef(send);
  useEffect(() => {
    latest.current = send;
  });

  useEffect(() => {
    if (!pending) return;
    let done = false;
    const fire = () => {
      if (done) return;
      done = true;
      setPending(null);
      latest.current(pending);
    };
    const timer = setTimeout(fire, UNDO_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'background' && fire());
    return () => {
      done = true;
      clearTimeout(timer);
      sub.remove();
    };
  }, [pending]);

  const start = useCallback((v: T) => setPending(v), []);
  const cancel = useCallback(() => setPending(null), []);
  return { pending, start, cancel };
}
