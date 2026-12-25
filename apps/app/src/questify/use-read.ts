import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { onReturn, type Pull } from "#src/api/use-fresh.ts";
import { appendPage, createSingleFlight } from "#src/questify/event-pages.ts";
import { fetchEventPage } from "#src/questify/questify-api.ts";
import type { OwnEvent } from "@questify/shared";

export type Read<T> = Pull &
  Readonly<{
    /** The last answer that fit; kept while a newer read is on its way or has failed. */
    data: T | null;
    /** The latest read failed: say so with a retry, never show it as an empty list. */
    failed: boolean;
    /** A retry is on its way: its button waits, so a press shows it was heard. */
    retrying: boolean;
    retry: () => void;
  }>;

/**
 * Reads when the screen opens, and again each time it gains focus, when the app comes back to the front, when the
 * connection returns, when `reloadOn` changes (a sync wrote something), on a pull and on retry. An answer that arrives
 * after a newer read began is dropped. `Loaded` draws the outline, the data and the failure of a read.
 */
export function useRead<T>(load: () => Promise<T | null>, reloadOn: readonly unknown[]): Read<T> {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  /** What a person asked for by hand, until its answer is there. */
  const [asked, setAsked] = useState<"retry" | "pull" | null>(null);
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const reading = useRef(false);
  const again = useCallback(() => setTick((current) => current + 1), []);
  // The first focus is the mount, which already reads; every later focus reads again.
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focused.current) again();
      focused.current = true;
      // A read on its way has its answer in a moment: asking again would only throw that one away.
      return onReturn(() => (reading.current ? undefined : again()));
    }, [again]),
  );
  const retry = useCallback(() => {
    setAsked("retry");
    again();
  }, [again]);
  const pull = useCallback(() => {
    setAsked("pull");
    again();
  }, [again]);
  useEffect(() => {
    let current = true;
    reading.current = true;
    // A loader that rejects counts as a failed read, so Retry never stays disabled.
    void loadRef
      .current()
      .catch(() => null)
      .then((answer) => {
        if (!current) return;
        reading.current = false;
        setFailed(answer === null);
        setAsked(null);
        if (answer !== null) setData(answer);
      });
    return () => {
      current = false;
    };
    // `reloadOn` is the caller's list of reasons to read again.
  }, [tick, ...reloadOn]);
  return { data, failed, retrying: asked === "retry", retry, pulling: asked === "pull", pull };
}

export type EventPages = Pull &
  Readonly<{
    rows: readonly OwnEvent[] | null;
    failed: boolean;
    retrying: boolean;
    retry: () => void;
    /** Null when the last page has been read. */
    more: (() => void) | null;
    /** The next page did not arrive; `more` asks for it again. */
    moreFailed: boolean;
  }>;

/** What tells one first page from another: its events and where it ends. */
const headOf = (page: Awaited<ReturnType<typeof fetchEventPage>>): string =>
  JSON.stringify([page?.nextCursor, page?.events.map((event) => event.eventId)]);

/** The caller's events, newest first: the passport with `played`, the history without it; pages are appended. */
export function useEventPages(played: boolean, reloadOn: readonly unknown[]): EventPages {
  const first = useRead(() => fetchEventPage(api.session, { played, cursor: null }), reloadOn);
  const [extra, setExtra] = useState<readonly OwnEvent[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [failedMore, setFailedMore] = useState(false);
  // A first page that changed replaces what was appended; one that is as it was leaves a long list where it stands.
  const head = headOf(first.data);
  useEffect(() => {
    setExtra([]);
    setCursor(undefined);
    setFailedMore(false);
  }, [head]);
  const [flight] = useState(createSingleFlight);
  const next = cursor === undefined ? (first.data?.nextCursor ?? null) : cursor;
  const more =
    next === null
      ? null
      : () =>
          void flight(async () => {
            const page = await fetchEventPage(api.session, { played, cursor: next });
            setFailedMore(page === null);
            if (page === null) return;
            setExtra((current) => appendPage(current, page.events));
            setCursor(page.nextCursor);
          });
  const { retrying, retry, pulling, pull } = first;
  return {
    rows: first.data === null ? null : [...first.data.events, ...extra],
    failed: first.failed || failedMore,
    retrying,
    retry,
    pulling,
    pull,
    more,
    moreFailed: failedMore,
  };
}
