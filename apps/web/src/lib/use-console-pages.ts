"use client";

import { useMemo, useState } from "react";
import { requestJson, type PostResult } from "#src/lib/post-json.ts";
import { useConsoleRead, type ConsoleRead } from "#src/lib/use-console-read.ts";

/**
 * One answer of a console list: its rows, where the next ones start (null after the last), and what it says beside
 * them, such as how many there are of each kind.
 */
export type RowsPage<Row, Cursor, Extra = undefined> = Readonly<{
  rows: readonly Row[];
  next: Cursor | null;
  extra?: Extra;
}>;

export type GrowingList<Row, Extra = undefined> = Readonly<{
  state: ConsoleRead<readonly Row[]>;
  /** Its first page, or the next one, is on its way. */
  busy: boolean;
  /** What the first page said beside its rows; undefined until it is there. */
  extra: Extra | undefined;
  reload: () => Promise<void>;
  /** Asks for the rows after the last one shown; null when that was all of them. */
  more: (() => Promise<PostResult>) | null;
  growing: boolean;
}>;

type Shown<Row, Cursor> = Pick<RowsPage<Row, Cursor>, "rows" | "next">;
/** The rows that came after the first page `of`, and where the next ones start. */
type Grown<Row, Cursor> = Shown<Row, Cursor> & Readonly<{ of: Shown<Row, Cursor> }>;

/** Everything shown of a list: its first page, and after it what somebody asked for since. */
export function joined<Row, Cursor>(
  first: Shown<Row, Cursor> | null,
  rest: Grown<Row, Cursor> | null,
): Shown<Row, Cursor> {
  if (first === null) {
    return { rows: [], next: null };
  }
  return rest?.of === first
    ? { rows: [...first.rows, ...rest.rows], next: rest.next }
    : { rows: first.rows, next: first.next };
}

/**
 * A console list that grows when somebody asks for more. Nothing reads it by itself, because the API keeps each of these
 * reads in the Admin log. `pathAfter(null)` is its first page; another address is another list, which starts over.
 */
export function useConsolePages<Row, Cursor, Extra = undefined>(
  pathAfter: (cursor: Cursor | null) => string,
  /** Hears where a page after the first one started, for a list whose answers don't say what comes next. */
  read: (body: unknown, from?: Cursor) => RowsPage<Row, Cursor, Extra> | undefined,
): GrowingList<Row, Extra> {
  const { state, busy, reload } = useConsoleRead(pathAfter(null), read);
  const first = state.kind === "ready" ? state.value : null;
  /** What came after the first page; it counts only as long as that page is still the one shown. */
  const [rest, setRest] = useState<Grown<Row, Cursor> | null>(null);
  const [growing, setGrowing] = useState(false);
  const shown = useMemo(() => joined(first, rest), [first, rest]);
  const grow = async (from: Cursor, of: Shown<Row, Cursor>): Promise<PostResult> => {
    setGrowing(true);
    const result = await requestJson("GET", pathAfter(from));
    setGrowing(false);
    const page = result.ok ? read(result.body, from) : undefined;
    if (page === undefined) {
      return { ...result, ok: false };
    }
    setRest((before) => ({
      of,
      rows: [...(before?.of === of ? before.rows : []), ...page.rows],
      next: page.next,
    }));
    return result;
  };
  const { next } = shown;
  return {
    state: state.kind === "ready" ? { ...state, value: shown.rows } : state,
    busy: busy || growing,
    extra: first?.extra,
    reload,
    more: next === null || first === null ? null : () => grow(next, first),
    growing,
  };
}
