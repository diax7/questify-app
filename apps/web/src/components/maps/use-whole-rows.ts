"use client";

import { useLayoutEffect, useState, type RefObject } from "react";
import { fewRows, heightOf, wholeRows } from "#src/lib/whole-rows.ts";

/** The button under the list, as high as every control. */
const MORE = 44;

/** So many rows of a list show, and so high they are together. */
export type Cut = Readonly<{ rows: number; height: number }>;

/** A list in a column, and what stands under it there. */
type Parts = Readonly<{
  column: RefObject<HTMLElement | null>;
  list: RefObject<HTMLElement | null>;
  under: RefObject<HTMLElement | null>;
}>;

type Drawn = Readonly<{ column: HTMLElement; list: HTMLElement; under: HTMLElement }>;

const rowsOf = (list: HTMLElement): readonly HTMLElement[] =>
  [...list.children].filter((row) => row instanceof HTMLElement);

function cutOf({ column, list, under }: Drawn): Cut {
  const heights = rowsOf(list).map((row) => row.offsetHeight);
  const style = getComputedStyle(column);
  // A column that is as high as it likes says how many rows are enough.
  const few = Number(style.getPropertyValue("--few"));
  const top = list.getBoundingClientRect().top - column.getBoundingClientRect().top;
  const free = column.clientHeight - top - under.offsetHeight - Number.parseFloat(style.rowGap);
  const rows =
    few > 0 ? fewRows(heights.length, few) : wholeRows({ rows: heights, free, more: MORE });
  return { rows, height: heightOf(heights.slice(0, rows)) };
}

/**
 * How much of a list shows so that it ends on a whole row, counted again when the column or a row changes its height.
 * Null while all of it shows: before it was measured, and once it is `opened`.
 */
export function useWholeRows(
  { column, list, under }: Parts,
  count: number,
  opened: boolean,
): Cut | null {
  const [cut, setCut] = useState<Cut | null>(null);
  useLayoutEffect(() => {
    const drawn = { column: column.current, list: list.current, under: under.current };
    if (opened || drawn.column === null || drawn.list === null || drawn.under === null) {
      setCut(null);
      return undefined;
    }
    const parts: Drawn = { column: drawn.column, list: drawn.list, under: drawn.under };
    const measure = () =>
      setCut((before) => {
        const now = cutOf(parts);
        return before?.rows === now.rows && before.height === now.height ? before : now;
      });
    measure();
    const watch = new ResizeObserver(measure);
    [parts.column, parts.under, ...rowsOf(parts.list)].forEach((part) => watch.observe(part));
    return () => watch.disconnect();
  }, [column, list, under, count, opened]);
  return cut;
}
