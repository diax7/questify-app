/** Asks again after each of the `waits` until what was asked for has come, and no more after the last. Returns how to stop. */
export function askUntil(
  came: () => boolean,
  ask: () => unknown,
  waits: readonly number[],
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = (turn: number): void => {
    const ms = waits[turn];
    if (ms === undefined) return;
    timer = setTimeout(() => {
      if (came()) return;
      void ask();
      wait(turn + 1);
    }, ms);
  };
  wait(0);
  return () => clearTimeout(timer);
}
