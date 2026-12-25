/**
 * Whether the API can be reached, told by the calls the app makes anyway: no native module. One lost call is normal in
 * a crowded hall, so `offline` waits for the second one in a row; any answer ends it.
 */
export type Reach = Readonly<{
  report: (answered: boolean) => void;
  /**
   * What a browser says about the network itself. Gone: no second lost call is needed to believe it, and an answer that
   * was already on its way does not deny it.
   */
  network: (there: boolean) => void;
  /** The last call got no answer. */
  lastFailed: () => boolean;
  /** A call got no answer just now, whatever has got through since: the reason of a read that has just failed. */
  justFailed: () => boolean;
  /** No call has got through for a while: what the whole app has to say. */
  offline: () => boolean;
  subscribe: (listener: () => void) => () => void;
  /** Told when a call gets through again: the moment to read once more what was missed. */
  onReturn: (listener: () => void) => () => void;
}>;

const LOST_IN_A_ROW = 2;
/** A screen learns of its lost call, and the app of an answer that was on its way, a moment later than it happened. */
const JUST_NOW_MS = 1_500;

type Listeners = Set<() => void>;

function join(listeners: Listeners, listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const tell = (listeners: Listeners): void => {
  for (const listener of listeners) listener();
};

export function createReach(now: () => number = () => Date.now()): Reach {
  let lost = 0;
  let lostAt = Number.NEGATIVE_INFINITY;
  let goneAt = Number.NEGATIVE_INFINITY;
  const watching: Listeners = new Set();
  const returning: Listeners = new Set();
  const become = (next: number): void => {
    if (next === lost) return;
    const back = next === 0;
    lost = next;
    tell(watching);
    if (back) tell(returning);
  };
  return {
    report(answered) {
      if (!answered) lostAt = now();
      else if (now() - goneAt < JUST_NOW_MS) return;
      become(answered ? 0 : Math.min(lost + 1, LOST_IN_A_ROW));
    },
    network(there) {
      goneAt = there ? Number.NEGATIVE_INFINITY : now();
      if (there) return;
      lostAt = goneAt;
      become(LOST_IN_A_ROW);
    },
    lastFailed: () => lost > 0,
    justFailed: () => lost > 0 || now() - lostAt < JUST_NOW_MS,
    offline: () => lost >= LOST_IN_A_ROW,
    subscribe: (listener) => join(watching, listener),
    onReturn: (listener) => join(returning, listener),
  };
}

export const reach = createReach();
