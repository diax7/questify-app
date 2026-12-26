"use client";

import { EXPEDITION } from "@questify/shared";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { nextSecondIn, remainingMs } from "#src/lib/big-screen.ts";
import { changesInMs, freshnessOf, type Freshness } from "#src/lib/screen-life.ts";

const STILL = "(prefers-reduced-motion: reduce)";
const UPRIGHT = "(orientation: portrait)";

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Whether this device asked for no movement: everything then shows its end state at once. */
export const useStill = (): boolean => useMedia(STILL);

/** Whether the screen stands upright. */
export const useUpright = (): boolean => useMedia(UPRIGHT);

/** Asks the screen to stay on where the browser can (Screen Wake Lock); a refusal changes nothing. */
export function useWakeLock(): void {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | undefined;
    const ask = () => {
      const wake = (
        navigator as { wakeLock?: { request: (type: "screen") => Promise<typeof lock> } }
      ).wakeLock;
      void wake
        ?.request("screen")
        .then((granted) => {
          lock = granted;
        })
        .catch(() => undefined);
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

/**
 * The milliseconds left to `at`, a moment on the server's clock. It moves on whenever a whole second is left, so every
 * number of a countdown stands for one second and none is left out.
 */
export function useTimeLeft(at: number, clockOffset: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const read = Date.now();
      setNow(read);
      timer = setTimeout(tick, nextSecondIn(remainingMs(at, clockOffset, read)));
    };
    tick();
    return () => clearTimeout(timer);
  }, [at, clockOffset]);
  return remainingMs(at, clockOffset, now);
}

/**
 * How fresh what is on the screen is, from when it was last confirmed (null while there is nothing to confirm). It goes by
 * the clock alone, so a connection that hangs without failing is noticed as soon as one that is gone.
 */
export function useFreshness(freshAt: number | null): Freshness {
  const [read, setRead] = useState<Readonly<{ of: number | null; as: Freshness }>>({
    of: null,
    as: "live",
  });
  useEffect(() => {
    if (freshAt === null) {
      return undefined;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      const age = Date.now() - freshAt;
      setRead({ of: freshAt, as: freshnessOf(age) });
      const wait = changesInMs(age);
      if (wait !== null) {
        timer = setTimeout(look, wait);
      }
    };
    look();
    return () => clearTimeout(timer);
  }, [freshAt]);
  return read.of === freshAt ? read.as : "live";
}

/** A number that counts to its new value in 600 ms when an answer changes it. The first value shows at once. */
export function useCountUp(value: number, still: boolean): number {
  const [shown, setShown] = useState(value);
  const latest = useRef(value);
  useEffect(() => {
    const from = latest.current;
    if (still || from === value) {
      latest.current = value;
      setShown(value);
      return undefined;
    }
    const start = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const part = Math.min(1, Math.max(0, now - start) / EXPEDITION.motion.count);
      const eased = 1 - (1 - part) ** 3;
      latest.current = Math.round(from + (value - from) * eased);
      setShown(latest.current);
      if (part < 1) {
        frame = requestAnimationFrame(draw);
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [value, still]);
  return shown;
}

/** Where a row stands in its list: its first edge and its middle. Offsets, so a row on the move reads where it goes. */
type Spot = Readonly<{ x: number; y: number }>;

function spotOf(item: HTMLElement, rtl: boolean): Spot {
  return {
    x: rtl ? item.offsetLeft + item.offsetWidth : item.offsetLeft,
    y: item.offsetTop + item.offsetHeight / 2,
  };
}

function move(item: HTMLElement, from: Spot | undefined, to: Spot): void {
  if (from === undefined) {
    item.animate(
      [
        { opacity: 0, transform: "translateY(60%)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: EXPEDITION.motion.reveal, easing: "ease-out" },
    );
    return;
  }
  const [x, y] = [from.x - to.x, from.y - to.y];
  if (Math.abs(x) < 1 && Math.abs(y) < 1) {
    return;
  }
  // The one that climbs passes over the others and stands out a little on the way.
  const climbs = y > 0 || x !== 0;
  const layer = climbs ? 2 : 1;
  item.animate(
    [
      { transform: `translate(${x}px, ${y}px)`, zIndex: layer },
      {
        transform: `translate(${x / 2}px, ${y / 2}px) scale(${climbs ? 1.04 : 1})`,
        zIndex: layer,
      },
      { transform: "none", zIndex: layer },
    ],
    { duration: EXPEDITION.motion.fly, easing: "ease-in-out" },
  );
}

/** Where every row stood, and the size of the list then. */
type Places = Readonly<{ size: string; spots: ReadonlyMap<string, Spot> }>;

/**
 * Rows that change places pass each other (ADR-855): after an answer each row starts from where its player stood and goes
 * to where it stands now. A row is known by its `data-key`. Nothing moves the first time, on a device that asked for no
 * movement, or when the list itself has another size than before: a window made full screen moves every row, and nobody
 * passed anybody.
 */
export function useRowMoves(
  list: RefObject<HTMLElement | null>,
  rows: unknown,
  still: boolean,
): void {
  const before = useRef<Places | null>(null);
  useLayoutEffect(() => {
    if (list.current === null) {
      return;
    }
    const { offsetWidth, offsetHeight, children } = list.current;
    const rtl = getComputedStyle(list.current).direction === "rtl";
    const items = [...children].filter((item) => item instanceof HTMLElement);
    const size = `${offsetWidth}x${offsetHeight}`;
    const spots = new Map(items.map((item) => [item.dataset["key"] ?? "", spotOf(item, rtl)]));
    const known = before.current;
    before.current = { size, spots };
    if (still || known === null || known.size !== size) {
      return;
    }
    for (const item of items) {
      const key = item.dataset["key"] ?? "";
      move(item, known.spots.get(key), spots.get(key) ?? spotOf(item, rtl));
    }
  }, [list, rows, still]);
}

/**
 * A number that goes up by one every `ms` while its scene is on the screen. `memory`, above the scene, holds where its
 * next turn begins: one further, so every photo and every sponsor gets its time.
 */
export function useTurns(memory: RefObject<number>, ms: number): number {
  const [step, setStep] = useState(() => memory.current);
  useEffect(() => {
    const timer = setInterval(() => setStep((before) => before + 1), ms);
    return () => clearInterval(timer);
  }, [ms]);
  useEffect(() => {
    memory.current = step + 1;
  }, [memory, step]);
  return step;
}
