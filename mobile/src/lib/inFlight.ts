/** Callers asking for the same uid and key while a request is running get that request. Finished ones are not kept. */
export function shareInFlight<T>(load: (uid: string) => Promise<T>) {
  let running: { uid: string; key: unknown; result: Promise<T> } | null = null;
  return (uid: string, key?: unknown): Promise<T> => {
    if (running?.uid === uid && running.key === key) return running.result;
    const entry = { uid, key, result: load(uid) };
    running = entry;
    const done = () => {
      if (running === entry) running = null;
    };
    entry.result.then(done, done);
    return entry.result;
  };
}
