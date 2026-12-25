"use client";

import type { MatrixRow } from "@questify/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { changedPath, readMatrix } from "#src/lib/console-translations.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { afterRead, type ConsoleRead } from "#src/lib/use-console-read.ts";

type Rows = readonly MatrixRow[];

/** The changed texts from the one at `from` on, however many answers they take; undefined when one does not come. */
async function changedFrom(from: number): Promise<Rows | undefined> {
  const result = await requestJson("GET", changedPath(from));
  const page = result.ok ? readMatrix(result.body) : undefined;
  if (page === undefined) {
    return undefined;
  }
  const next = from + page.rows.length;
  if (page.rows.length === 0 || next >= page.total) {
    return page.rows;
  }
  const rest = await changedFrom(next);
  return rest === undefined ? undefined : [...page.rows, ...rest];
}

/** The rows with a saved one in its place, or after the others when nobody had changed that text before. */
const withRow = (rows: Rows, saved: MatrixRow): Rows =>
  rows.some(({ key }) => key === saved.key)
    ? rows.map((row) => (row.key === saved.key ? saved : row))
    : [...rows, saved];

/**
 * Every text an admin changed. The page has the shipped ones itself, so these are all it needs from the server. `keep`
 * lays the answer to a save over them.
 */
export function useChangedTexts(): Readonly<{
  state: ConsoleRead<Rows>;
  reload: () => Promise<void>;
  keep: (saved: MatrixRow) => void;
}> {
  const [state, setState] = useState<ConsoleRead<Rows>>({ kind: "loading" });
  /** Which reading is the last one: a late answer of an earlier one is dropped. */
  const turn = useRef(0);
  const reload = useCallback(async () => {
    turn.current += 1;
    const mine = turn.current;
    const rows = await changedFrom(0);
    if (mine === turn.current) {
      setState((before) => afterRead(before, rows, false));
    }
  }, []);
  useEffect(() => {
    void reload();
    return () => {
      turn.current += 1;
    };
  }, [reload]);
  const keep = useCallback(
    (saved: MatrixRow) =>
      setState((now) =>
        now.kind === "ready" ? { ...now, value: withRow(now.value, saved) } : now,
      ),
    [],
  );
  return { state, reload, keep };
}
