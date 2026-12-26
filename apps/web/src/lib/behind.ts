/**
 * What this page shows that is older than a change made on it: its lists read again a moment after every change, and a form
 * takes its values once, when it opens. A form that opened within that moment would hold what was there before, and saving
 * it would take the first change back. So the reads say here when they fall behind, and what opens waits for them
 * (`useCaughtUp`).
 */

/** Brings one read up to date, or waits for the change that is on its way. */
type CatchUp = () => Promise<unknown>;

const behind = new Map<object, CatchUp>();
const listeners = new Set<() => void>();
const tell = (): void => listeners.forEach((hear) => hear());

/** The read `who` shows a state that a change made here has overtaken; `catchUp` reads it again now. */
export function fellBehind(who: object, catchUp: CatchUp): void {
  behind.set(who, catchUp);
  tell();
}

/** The read `who` has brought what the change made, or is not shown any more. */
export function caughtUp(who: object): void {
  if (behind.delete(who)) {
    tell();
  }
}

/** Whether everything on this page is as new as the last change made on it. */
export const isUpToDate = (): boolean => behind.size === 0;

/** Hears every read that falls behind or catches up. Returns the way to stop. */
export function onBehind(hear: () => void): () => void {
  listeners.add(hear);
  return () => {
    listeners.delete(hear);
  };
}

/**
 * How long each round of reading rests before the next. A change may still be on its way when the reads are asked for, and
 * leaves them behind once more, so the first ones follow at once; a server that did not answer is given a moment.
 */
const RESTS_MS = [0, 0, 1_000, 3_000, 0];

const rest = (ms: number): Promise<void> => new Promise((go) => setTimeout(go, ms));

async function readAll(): Promise<boolean> {
  for (const ms of RESTS_MS) {
    await Promise.all([...behind.values()].map((catchUp) => catchUp()));
    // What follows an answer happens first: a page asks for its list again right after its change was taken.
    await rest(0);
    if (isUpToDate()) {
      return true;
    }
    await rest(ms);
  }
  return isUpToDate();
}

let reading: Promise<boolean> | undefined;

/**
 * Brings everything up to date at once, once for all who wait for it. Resolves to whether that worked: an answer that did
 * not come leaves it behind.
 */
export function catchUpNow(): Promise<boolean> {
  reading ??= readAll().finally(() => {
    reading = undefined;
  });
  return reading;
}
