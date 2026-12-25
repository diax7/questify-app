"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/console.module.css";
import { Days } from "#src/components/console/Days.tsx";
import { useNewRows } from "#src/components/console/use-new-rows.ts";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { translatorFor } from "#src/lib/language.ts";
import type { GrowingList } from "#src/lib/use-console-pages.ts";
import { Button } from "#src/ui/Button.tsx";
import { List } from "#src/ui/ListRow.tsx";

/**
 * The rows of a `useConsolePages` list, `empty` when there are none, and the button for more. While other rows are on
 * their way the ones shown step back, and say so to a screen reader (`aria-busy`).
 */
export function GrowingRows<Row>({
  language,
  label,
  list,
  empty,
  row,
  frame = (rows) => <List {...(label === undefined ? {} : { label })}>{rows}</List>,
  momentOf,
}: Readonly<{
  language: Language;
  /** The list's name for a screen reader, when no heading right above it names it. */
  label?: string;
  list: Omit<GrowingList<Row>, "extra">;
  empty: ReactNode;
  /** One row, a `ListRow` with its own `key`. */
  row: (row: Row) => ReactNode;
  /** What holds the rows when it is not a `List`: a `Sheet`, whose rows are `SheetRow`s. */
  frame?: (rows: ReactNode) => ReactNode;
  /** When what a row tells happened, for rows that stand under their days. */
  momentOf?: (row: Row) => string;
}>) {
  const refuse = useRefusal(language);
  const { more, growing } = list;
  const { box, asked, gaveUp } = useNewRows(
    list.state.kind === "ready" ? list.state.value.length : 0,
  );
  const grow = async (ask: NonNullable<typeof more>) => {
    asked();
    const result = await ask();
    if (!result.ok) {
      gaveUp();
      refuse(result);
    }
  };
  return (
    <Answer language={language} read={list}>
      {(rows) => (
        <>
          {rows.length === 0 ? (
            empty
          ) : (
            <div
              ref={box}
              className={list.busy && !growing ? styles.waits : undefined}
              aria-busy={list.busy}
            >
              {momentOf === undefined ? (
                frame(rows.map(row))
              ) : (
                <Days language={language} items={rows} momentOf={momentOf} row={row} />
              )}
            </div>
          )}
          {more === null ? null : (
            <Button disabled={growing} aria-busy={growing} onClick={() => void grow(more)}>
              {translatorFor(language)("tickets.more")}
            </Button>
          )}
        </>
      )}
    </Answer>
  );
}
