"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { startBeat } from "#src/lib/beat.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { FROM_A_TIMER, afterChanges, requestJson, type PostResult } from "#src/lib/post-json.ts";
import { useBehind } from "#src/lib/use-behind.ts";

/** One answer of a list: its rows, where the next ones start, and what else it says (counts, a switch). */
export type Page<Row, Extra> = Readonly<{
  rows: readonly Row[];
  next: string | null;
  extra: Extra;
}>;

export type Pages<Row, Extra> =
  | Readonly<{ kind: "loading" }>
  | Readonly<{ kind: "failed" }>
  /** `at` is when the answer came. `late` says a newer one was asked for and did not come: `ui/Late.tsx` shows both. */
  | (Page<Row, Extra> & Readonly<{ kind: "ready"; at: Date; late: boolean }>);

/** The API gives at most this many rows at once. */
export const PAGE_MOST = 100;
const PAGE_LEAST = 50;

/** How many rows to ask for when the list is read again: what is shown now, so nothing a person has opened goes away. */
export const pageSize = (shown: number, least = PAGE_LEAST): number =>
  Math.min(PAGE_MOST, Math.max(least, shown));

const LONGEST_WAIT_S = 60;

/** How long the API asked to be left alone (429); null for any other answer. */
export function waitAsked(result: PostResult): number | null {
  if (result.ok || result.status !== 429) {
    return null;
  }
  const details = isRecord(result.body) ? result.body["details"] : undefined;
  const seconds = isRecord(details) ? Number(details["retryAfterSeconds"]) : Number.NaN;
  return Math.min(LONGEST_WAIT_S, seconds > 0 ? seconds : 5) * 1000;
}

/** What stands on screen after a read that brought nothing: what was read last, marked as late, when there is any. */
export const afterNoAnswer = <Row, Extra>(before: Pages<Row, Extra>): Pages<Row, Extra> =>
  before.kind === "ready" ? { ...before, late: true } : { kind: "failed" };

const withQuery = (path: string, query: string): string =>
  query === "" ? path : `${path}${path.includes("?") ? "&" : "?"}${query}`;

/** What one answer is asked for: how many rows, unless this API's answers have a size of their own, and after which one. */
const queryFor = (rows: number, from: string, sized: boolean | undefined): string =>
  [sized === false ? "" : `limit=${rows}`, from].filter((part) => part !== "").join("&");

type Options<Row, Extra> = Readonly<{
  /** The list's address with its filter, without `limit` and `cursor`. Another address is another list. */
  path: string;
  /** undefined means the answer was not the expected shape. */
  read: (body: unknown) => Page<Row, Extra> | undefined;
  /** The event's own address: a change made under it reads the list again. */
  under: string;
  everyMs?: number;
  /** The fewest rows to ask for, when the page has to see more than it shows. */
  least?: number;
  /** The most rows one answer of this API holds, when that is not `PAGE_MOST`. */
  most?: number;
  /** False for an API whose answers have a size of their own and that takes no `limit`. */
  sized?: boolean;
  /** How this API is asked for the rows after the last one shown, when that is not by a `cursor`. */
  after?: (next: string) => string;
  /**
   * The rows of the address before stay in sight until those of a new one are there: for a search, whose address changes
   * with the typing.
   */
  keep?: boolean;
}>;

const byCursor = (next: string): string => `cursor=${encodeURIComponent(next)}`;

/** A list as `usePages` gives it, for what draws it. */
export type PagedList<Row extends Readonly<{ id: string }>, Extra> = ReturnType<
  typeof usePages<Row, Extra>
>;

/** A list as it stands, and the address it was read from. */
type Held<Row, Extra> = Readonly<{
  of: string;
  pages: Pages<Row, Extra>;
  extra: Extra | undefined;
}>;

/**
 * What is held after `change` on the list at `path`. A change that finds nothing to change leaves it as it was: rows that
 * are put back into a list somebody has left meanwhile do not push the open one aside.
 */
export function heldAfter<Row, Extra>(
  now: Held<Row, Extra>,
  path: string,
  change: (before: Pages<Row, Extra>) => Pages<Row, Extra>,
): Held<Row, Extra> {
  const before: Pages<Row, Extra> = now.of === path ? now.pages : { kind: "loading" };
  const pages = change(before);
  return pages === before
    ? now
    : { of: path, pages, extra: pages.kind === "ready" ? pages.extra : now.extra };
}

/**
 * What is held of the list at `path`. Another address is another list: it starts empty, or with `keep` shows the one
 * before until its own rows are there, and what still arrives for that one changes nothing.
 */
function useHeld<Row, Extra>(path: string, keep: boolean) {
  const [held, setHeld] = useState<Held<Row, Extra>>({
    of: path,
    pages: { kind: "loading" },
    extra: undefined,
  });
  const shown = useRef(0);
  const put = useCallback(
    (change: (before: Pages<Row, Extra>) => Pages<Row, Extra>) =>
      setHeld((now) => {
        const next = heldAfter(now, path, change);
        shown.current = next.pages.kind === "ready" ? next.pages.rows.length : 0;
        return next;
      }),
    [path],
  );
  /** Whether what is held belongs to this address. */
  const own = held.of === path;
  const pages: Pages<Row, Extra> =
    own || (keep && held.pages.kind === "ready") ? held.pages : { kind: "loading" };
  const next = own && pages.kind === "ready" ? pages.next : null;
  return { pages, next, extra: held.extra, shown, put };
}

/** One answer of a list that is read again from its start, or why there is none. */
type Brought<Row, Extra> = Readonly<{ result: PostResult; page: Page<Row, Extra> | undefined }>;

/**
 * Reads a list from its start until it holds at least the rows that were in sight, however many answers that takes, so
 * what changed further down shows as well. `ask` sends one query; `stop` ends it when nobody waits for it any more.
 */
export async function readUpTo<Row, Extra>(
  shown: number,
  {
    ask,
    read,
    after,
    least,
    sized,
    stop,
  }: Readonly<{
    ask: (query: string) => Promise<PostResult>;
    read: (body: unknown) => Page<Row, Extra> | undefined;
    after: (next: string) => string;
    least: number;
    sized?: boolean | undefined;
    stop: () => boolean;
  }>,
): Promise<Brought<Row, Extra>> {
  let rows: readonly Row[] = [];
  let from = "";
  for (;;) {
    const result = await ask(queryFor(pageSize(shown - rows.length, least), from, sized));
    const page = result.ok ? read(result.body) : undefined;
    if (page === undefined || stop()) {
      return { result, page: undefined };
    }
    rows = [...rows, ...page.rows];
    if (page.next === null || rows.length >= shown) {
      return { result, page: { ...page, rows } };
    }
    from = after(page.next);
  }
}

/** How old a list is (`useBehind`), counted in the changes made under it since its rows were asked for. */
function useAge() {
  const age = useBehind();
  const changes = useRef(0);
  /** The read that runs, and after how many changes it was asked for. */
  const running = useRef<Readonly<{ of: number; read: Promise<void> }> | null>(null);
  return useMemo(
    () => ({
      /** A read from the start; it hears how many changes it knows of, and says so once it has `landed`. */
      reads: (ask: (of: number) => Promise<void>): Promise<void> => {
        const of = changes.current;
        const read = ask(of).finally(() => {
          if (running.current?.read === read) {
            running.current = null;
          }
        });
        running.current = { of, read };
        return read;
      },
      landed: (of: number, brought: boolean, result: PostResult) => {
        if (of === changes.current) {
          age.landed(brought, result);
        }
      },
      changed: (again: () => Promise<void>) => {
        changes.current += 1;
        age.fell(() => {
          const now = running.current;
          return now !== null && now.of === changes.current ? now.read : again();
        });
      },
      gone: age.gone,
    }),
    [age],
  );
}

/** Rows that were taken off, put back in front; one that a newer answer has brought back already is not there twice. */
export const inFront = <Row extends Readonly<{ id: string }>>(
  gone: readonly Row[],
  rows: readonly Row[],
): readonly Row[] => [...gone.filter(({ id }) => !rows.some((row) => row.id === id)), ...rows];

/** The rows of `before` changed by `change`; anything but a list that was read stays as it is. */
const withRows = <Row, Extra>(
  before: Pages<Row, Extra>,
  change: (rows: readonly Row[]) => readonly Row[],
): Pages<Row, Extra> =>
  before.kind === "ready" ? { ...before, rows: change(before.rows) } : before;

/** The list with a further page of it after its rows, and with what that answer says about the whole list. */
const withMore = <Row, Extra>(
  before: Pages<Row, Extra>,
  page: Page<Row, Extra>,
): Pages<Row, Extra> =>
  before.kind === "ready" ? { ...before, ...page, rows: [...before.rows, ...page.rows] } : before;

/**
 * Two lists of the same kind shown as one, `first` over `second`: what one of them still waits for, or could not read,
 * counts for both. A row that is in both, because it moved on between the two answers, is shown where it is now.
 */
export function joinPages<Row extends Readonly<{ id: string }>, Extra>(
  first: Pages<Row, Extra>,
  second: Pages<Row, Extra>,
): Pages<Row, Extra> {
  if (first.kind !== "ready" || second.kind !== "ready") {
    return { kind: first.kind === "failed" || second.kind === "failed" ? "failed" : "loading" };
  }
  const moved = new Set(second.rows.map(({ id }) => id));
  return {
    ...second,
    next: first.next,
    rows: [...first.rows.filter(({ id }) => !moved.has(id)), ...second.rows],
    at: first.at < second.at ? first.at : second.at,
    late: first.late || second.late,
  };
}

/**
 * Reads what is shown of a list, from the start. Every read, and every ask for further rows, is a new round: what an older
 * one still brings is dropped.
 */
function useRounds<Row, Extra>(
  {
    path,
    read,
    after,
    least,
    sized,
  }: Required<Pick<Options<Row, Extra>, "path" | "read" | "after" | "least">> &
    Readonly<{ sized: boolean | undefined }>,
  { shown, put }: Pick<ReturnType<typeof useHeld<Row, Extra>>, "shown" | "put">,
  age: ReturnType<typeof useAge>,
) {
  const [growing, setGrowing] = useState(false);
  const round = useRef(0);
  /** The round in which further rows were asked for, until they are there. */
  const further = useRef(0);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** Reads what is shown, from the start. */
  const start = useCallback(
    (quiet: boolean, patient = true): Promise<void> =>
      age.reads(async (of) => {
        round.current += 1;
        const mine = round.current;
        clearTimeout(wait.current);
        const headers = quiet ? FROM_A_TIMER : {};
        const { result, page } = await readUpTo(shown.current, {
          ask: (query) => requestJson("GET", withQuery(path, query), undefined, headers),
          read,
          after,
          least,
          sized,
          stop: () => mine !== round.current,
        });
        if (mine !== round.current) {
          return;
        }
        setGrowing(false);
        const slow = waitAsked(result);
        if (slow !== null && patient) {
          wait.current = setTimeout(() => void start(quiet, false), slow);
          return;
        }
        put((before) =>
          page === undefined
            ? afterNoAnswer(before)
            : { kind: "ready", ...page, at: new Date(), late: false },
        );
        age.landed(of, page !== undefined, result);
      }),
    [path, read, after, least, sized, put, shown, age],
  );
  return { growing, setGrowing, round, further, wait, start };
}

/**
 * A list of the event that grows by itself: its first page, further pages on request, and the whole of what is shown
 * again every minute while the page is looked at and right after anything in the event was changed here. None of the reads
 * it makes by itself keeps the session alive (CP12). A list longer than one answer holds is read again only after a change.
 *
 * When the API asks to slow down, nothing is said the first time: it waits as long as it was told and asks once more.
 */
export function usePages<Row extends Readonly<{ id: string }>, Extra>({
  path,
  read,
  under,
  everyMs = 60_000,
  least = PAGE_LEAST,
  most = PAGE_MOST,
  sized,
  after = byCursor,
  keep = false,
}: Options<Row, Extra>) {
  const { pages, next, extra, shown, put } = useHeld<Row, Extra>(path, keep);
  const age = useAge();
  const { growing, setGrowing, round, further, wait, start } = useRounds(
    { path, read, after, least, sized },
    { shown, put },
    age,
  );

  useEffect(() => {
    shown.current = 0;
    void start(false);
    const stopBeat = startBeat(() => {
      // Reading it again now would throw away the further rows that somebody has just asked for.
      if (shown.current <= most && further.current !== round.current) {
        void start(true);
      }
    }, everyMs);
    const again = () => start(true);
    const stopHearing = afterChanges(`${under}/`, again, () => age.changed(again));
    return () => {
      age.gone();
      round.current += 1;
      clearTimeout(wait.current);
      stopBeat();
      stopHearing();
    };
  }, [start, under, everyMs, most, shown, age, further, round, wait]);

  /**
   * The rows after the last one shown. Resolves to the answer, or to null when something was changed meanwhile: the list
   * is then read again as far as it was shown, and these rows are not in it.
   */
  const grow = async (cursor: string): Promise<PostResult | null> => {
    round.current += 1;
    const mine = round.current;
    further.current = mine;
    setGrowing(true);
    const more = queryFor(PAGE_LEAST, after(cursor), sized);
    const result = await requestJson("GET", withQuery(path, more));
    if (mine !== round.current) {
      return null;
    }
    further.current = 0;
    setGrowing(false);
    const page = result.ok ? read(result.body) : undefined;
    if (page !== undefined) {
      put((before) => withMore(before, page));
    }
    return result;
  };

  return {
    pages,
    /** What the last answer said beside its rows, also while another filter's rows are on their way. */
    extra,
    /** Reads it again because somebody pressed for it. */
    reload: () => {
      put((before) => (before.kind === "failed" ? { kind: "loading" } : before));
      return start(false);
    },
    more: next === null ? null : () => grow(next),
    growing,
    /**
     * Takes rows off the list at once: the server has confirmed that they are dealt with, or is about to. An answer that
     * was asked for before that would bring them back, so it is dropped. What it returns puts them back, in front.
     */
    drop: (ids: readonly string[]) => {
      round.current += 1;
      setGrowing(false);
      const gone = pages.kind === "ready" ? pages.rows.filter((row) => ids.includes(row.id)) : [];
      put((before) => withRows(before, (rows) => rows.filter((row) => !ids.includes(row.id))));
      return () => put((before) => withRows(before, (rows) => inFront(gone, rows)));
    },
  };
}
