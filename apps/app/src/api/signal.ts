import { useSyncExternalStore } from "react";
import { reach, type Reach } from "#src/api/reach.ts";

/** What the strip under the header says. Most of the time: nothing. */
export type Signal = "lost" | "back" | undefined;

/** How long the strip says that the connection is back. */
export const BACK_MS = 2_000;

/** One for the whole app, so the strip of the next screen goes on where the last one was. */
export function createSignal(source: Pick<Reach, "offline" | "subscribe">) {
  let shown: Signal;
  let leaving: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const show = (next: Signal): void => {
    if (next === shown) return;
    shown = next;
    for (const listener of listeners) listener();
  };
  source.subscribe(() => {
    if (source.offline()) {
      clearTimeout(leaving);
      show("lost");
    } else if (shown === "lost") {
      show("back");
      leaving = setTimeout(() => show(undefined), BACK_MS);
    }
  });
  return {
    value: (): Signal => shown,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const signal = createSignal(reach);

export const useSignal = (): Signal =>
  useSyncExternalStore(signal.subscribe, signal.value, signal.value);
