"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { startBeat } from "#src/lib/beat.ts";
import { FROM_A_TIMER, requestJson } from "#src/lib/post-json.ts";
import { useBehind } from "#src/lib/use-behind.ts";

export type ConsoleRead<T> =
  | Readonly<{ kind: "loading" }>
  /** `gone`: the server knows no such thing, so asking again would not help; the page leads back instead. */
  | Readonly<{ kind: "failed"; gone?: true }>
  /** `at` is when the answer came. `late` says a newer one was asked for and did not come: `ui/Late.tsx` shows both. */
  | Readonly<{ kind: "ready"; value: T; at: Date; late: boolean }>;

/**
 * What stands on screen after a read. One that fails keeps the last answer and marks it as late, whoever asked for it:
 * nothing somebody is typing beside it goes away. Only a first read that fails has nothing to show, and one that was asked
 * for and says that the thing is gone.
 */
export function afterRead<T>(
  before: ConsoleRead<T>,
  value: T | undefined,
  quiet: boolean,
  at: Date = new Date(),
  gone = false,
): ConsoleRead<T> {
  if (value !== undefined) {
    return { kind: "ready", value, at, late: false };
  }
  if (before.kind === "ready" && (quiet || !gone)) {
    return { ...before, late: true };
  }
  return gone ? { kind: "failed", gone } : { kind: "failed" };
}

/**
 * A list that Questify's support is not shown, such as the souvenirs: the server knows none for them, and the page around
 * it stands without. Only that answer means `none`; one that did not come is missing like any other.
 */
export const orNone = <T, Read extends Readonly<{ state: ConsoleRead<T> }>>(
  read: Read & Readonly<{ state: ConsoleRead<T> }>,
  none: T,
): Omit<Read, "state"> & Readonly<{ state: ConsoleRead<T> }> => ({
  ...read,
  state:
    read.state.kind === "failed" && read.state.gone === true
      ? { kind: "ready", value: none, at: new Date(), late: false }
      : read.state,
});

/**
 * One read of a console API path, checked by `read` (undefined means the answer was not the expected shape). The last
 * answer stays on screen while the next is on its way.
 *
 * - `reload` is for a press ("Try again").
 * - `refresh` is for what the page does by itself, and so is `everyMs` (only while the page is looked at). Neither keeps
 *   the admin's session alive (CP12).
 *
 * When one fails, the last answer stays and is marked `late`; without one the screen says so.
 *
 * The console answers one read at a time per admin and bucket, so a new one waits for the one that runs. A session that
 * has ended is not this hook's to say: the shell does, over every page (`ui/SessionGate.tsx`).
 */
export function useConsoleRead<T>(
  path: string,
  read: (body: unknown) => T | undefined,
  everyMs?: number,
): Readonly<{
  state: ConsoleRead<T>;
  /** An answer somebody waits for is on its way: the first one, another address, "Try again". */
  busy: boolean;
  reload: () => Promise<void>;
  refresh: () => Promise<void>;
  /** Something was changed: the read that runs now may not know it, so its answer is dropped. A `refresh` must follow. */
  outdate: () => void;
}> {
  const [state, setState] = useState<ConsoleRead<T>>({ kind: "loading" });
  const [busy, setBusy] = useState(true);
  const running = useRef<Promise<void> | null>(null);
  /** The read that ran when another one was asked for: what it brings may be older than the change that one is about. */
  const overtaken = useRef<Promise<void> | null>(null);
  /** The path this page is about now: a late answer for the one before it is dropped. */
  const wanted = useRef(path);
  const age = useBehind();
  const renew = useRef<() => Promise<void>>(() => Promise.resolve());
  const start = useCallback(
    (quiet: boolean): Promise<void> => {
      const ask = async () => {
        if (!quiet) {
          setBusy(true);
        }
        const result = await requestJson("GET", path, undefined, quiet ? FROM_A_TIMER : {});
        if (wanted.current === path && overtaken.current !== asked) {
          setBusy(false);
          const value = result.ok ? read(result.body) : undefined;
          const gone = !result.ok && result.status === 404;
          setState((before) => afterRead(before, value, quiet, new Date(), gone));
          age.landed(value !== undefined, result);
        }
      };
      const asked = ask().finally(() => {
        if (running.current === asked) {
          running.current = null;
        }
      });
      running.current = asked;
      return asked;
    },
    [path, read, age],
  );
  const outdate = useCallback(() => {
    overtaken.current = running.current;
    age.fell(() => {
      const newest = running.current;
      return newest === null || newest === overtaken.current ? renew.current() : newest;
    });
  }, [age]);
  /**
   * After the read that runs now, which may have been asked before the change this one is about: its answer is dropped.
   * When this one is overtaken in its turn, the read that takes its place is waited for too: whoever waits finds what is
   * there now.
   */
  const next = useCallback(
    async (quiet: boolean) => {
      outdate();
      await running.current;
      const settle = async (): Promise<void> => {
        const asked = running.current ?? start(quiet);
        await asked;
        if (overtaken.current === asked && wanted.current === path) {
          await settle();
        }
      };
      await settle();
    },
    [outdate, start, path],
  );
  const reload = useCallback(() => next(false), [next]);
  const refresh = useCallback(() => next(true), [next]);
  useEffect(() => {
    renew.current = refresh;
  }, [refresh]);
  useEffect(() => age.gone, [path, age]);
  useEffect(() => {
    if (wanted.current !== path) {
      wanted.current = path;
      running.current = null;
    }
    void (running.current ?? start(false));
    return everyMs === undefined
      ? undefined
      : startBeat(() => void (running.current ?? start(true)), everyMs);
  }, [path, start, everyMs]);
  return { state, busy, reload, refresh, outdate };
}
