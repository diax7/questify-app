type Listener = () => void;

const listeners = new Set<Listener>();

/** The sync provider listens here so that a completion from any screen starts its debounce. */
export function onCompletion(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A quest was finished (called from `seal/follow.ts`, where every kind of quest ends). */
export function noteCompletion(): void {
  for (const listener of listeners) listener();
}
