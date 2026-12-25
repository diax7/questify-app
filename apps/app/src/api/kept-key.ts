export type KeptKey = Readonly<{
  /** The Idempotency-Key for this request: the one it went out with before, when it is sent again. */
  of: (request: string) => string;
  /** The server did it: the same request made later is a new one. */
  done: () => void;
}>;

/**
 * One request keeps its key until the server says that it was done. After an answer that was lost, the same press is
 * answered again and is not judged as a new one. That costs nothing after a refusal, because the server lets go of a key
 * it refused (ADR-848). Only the last request is remembered.
 */
export function keepKey(newKey: () => string): KeptKey {
  let kept: Readonly<{ request: string; key: string }> | null = null;
  return {
    of: (request) => {
      if (kept?.request !== request) kept = { request, key: newKey() };
      return kept.key;
    },
    done: () => {
      kept = null;
    },
  };
}
