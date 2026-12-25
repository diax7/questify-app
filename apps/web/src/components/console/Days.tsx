"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import styles from "#src/components/console/console.module.css";
import { agoText, minutesSince } from "#src/lib/ago.ts";
import { clockIn } from "#src/lib/clock.ts";
import { SAUDI_ZONE } from "#src/lib/console-questify.ts";
import { byDay, dayTitle, stampText } from "#src/lib/console-today.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useNow } from "#src/lib/use-now.ts";
import { Muted } from "#src/ui/Feedback.tsx";
import { List } from "#src/ui/ListRow.tsx";

/** When a row under its day happened: the first thing in it, in a column of its own (the row's `picture`). */
export function Moment({ at }: Readonly<{ at: string }>) {
  return (
    <time className={styles.moment} dateTime={at}>
      {clockIn(new Date(at), SAUDI_ZONE)}
    </time>
  );
}

/** When a row of a short list happened, by its day and time: its `figure`, so all of them stand under each other. */
export function Stamp({ language, at }: Readonly<{ language: Language; at: string }>) {
  const now = useNow();
  return now === null ? null : <time dateTime={at}>{stampText(at, now, language)}</time>;
}

/** How long a request waits already: the `figure` of its row, so the ones that wait longest are seen down the list. */
export function Asked({ language, at }: Readonly<{ language: Language; at: string }>) {
  const now = useNow();
  return now === null ? null : (
    <time dateTime={at}>{agoText(minutesSince(at, now), language)}</time>
  );
}

/**
 * What happened, under the day it happened on, so a row only says the time. Whose clock that is stands once, beside the
 * first day.
 */
export function Days<Item>({
  language,
  items,
  momentOf,
  row,
  as: Tag = "h2",
}: Readonly<{
  language: Language;
  items: readonly Item[];
  momentOf: (item: Item) => string;
  /** One row, a `ListRow` with its own `key`. */
  row: (item: Item) => ReactNode;
  /** The headings' place in the page's outline. */
  as?: "h2" | "h3";
}>) {
  const now = useNow();
  return (
    <div className={styles.days}>
      {byDay(items, momentOf).map(({ at, items: rows }, index) => {
        const title = dayTitle(at, now, language);
        return (
          <section key={at} className={styles.part} aria-label={title}>
            <div className={styles.dayHead}>
              <Tag className={styles.day}>{title}</Tag>
              {index === 0 ? <Muted as="span">{translatorFor(language)("hq.clock")}</Muted> : null}
            </div>
            <List label={title}>{rows.map(row)}</List>
          </section>
        );
      })}
    </div>
  );
}
