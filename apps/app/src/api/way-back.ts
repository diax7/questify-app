import type { Reach } from "#src/api/reach.ts";

/** How long the app waits before it asks for the connection again; spread, so that a hall never asks in one voice. */
export const askAgainMs = (random: () => number = Math.random): number =>
  Math.round(9_000 + random() * 2_000);
/** The longest wait when there is a reason to hope: the app is in front again, or the browser found a network. */
const SOON_MS = 1_500;

type Watch = (listener: (there: boolean) => void) => () => void;

type Deps = Readonly<{
  reach: Pick<Reach, "lastFailed" | "network" | "subscribe">;
  /** The lightest call there is. What it answers does not matter, only that something does. */
  ask: () => Promise<unknown>;
  front: Readonly<{ here: () => boolean; onChange: Watch }>;
  /** Whether the phone has a network, where the system says so (the browser). */
  onNetwork: Watch;
  random?: () => number;
}>;

/**
 * While the last call got no answer and the app is in front, asks about every ten seconds whether the server can be
 * reached again. The first call that gets through makes `reach` say so, and the screens read again by themselves: a
 * person never has to press "Try again".
 */
export function watchWayBack({ reach, ask, front, onNetwork, random = Math.random }: Deps) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let asking = false;
  let watching = true;
  const cancel = (): void => {
    clearTimeout(timer);
    timer = undefined;
  };
  const plan = (wait: number): void => {
    const wanted = watching && reach.lastFailed() && front.here();
    if (!wanted || asking || timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      asking = true;
      void ask()
        .catch(() => undefined)
        .then(() => {
          asking = false;
          plan(askAgainMs(random));
        });
    }, wait);
  };
  const soon = (): void => {
    cancel();
    plan(random() * SOON_MS);
  };
  const stops = [
    reach.subscribe(() => (reach.lastFailed() ? plan(askAgainMs(random)) : cancel())),
    front.onChange((here) => (here ? soon() : cancel())),
    onNetwork((there) => {
      reach.network(there);
      if (there) soon();
    }),
  ];
  return (): void => {
    watching = false;
    cancel();
    for (const stop of stops) stop();
  };
}
