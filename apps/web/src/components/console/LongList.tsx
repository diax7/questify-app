"use client";

import type { Language } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { useNewRows } from "#src/components/console/use-new-rows.ts";
import { translatorFor } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { List } from "#src/ui/ListRow.tsx";

/**
 * A list the page has read whole and shows in steps: its `first` rows, and a button for as many again. `row` draws a
 * `ListRow` with its own `key`; `frame` is what holds the rows when that is not a `List` (a `Sheet`).
 */
export function LongList<Row>({
  language,
  label,
  rows,
  first,
  row,
  frame = (shown) => <List {...(label === undefined ? {} : { label })}>{shown}</List>,
}: Readonly<{
  language: Language;
  /** The list's name for a screen reader, when no heading right above it names it. */
  label?: string;
  rows: readonly Row[];
  first: number;
  row: (row: Row) => ReactNode;
  frame?: (rows: ReactNode) => ReactNode;
}>) {
  const [most, setMost] = useState(first);
  const shown = rows.slice(0, Math.max(most, first));
  const { box, asked } = useNewRows(shown.length);
  return (
    <>
      <div ref={box}>{frame(shown.map(row))}</div>
      {shown.length === rows.length ? null : (
        <Button
          onClick={() => {
            asked();
            setMost(shown.length + Math.max(first, 10));
          }}
        >
          {translatorFor(language)("tickets.more")}
        </Button>
      )}
    </>
  );
}
