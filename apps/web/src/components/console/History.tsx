"use client";

import type { Language } from "@questify/shared";
import { useState, type ReactNode } from "react";
import styles from "#src/components/console/console.module.css";
import { Days, Moment } from "#src/components/console/Days.tsx";
import { useNewRows } from "#src/components/console/use-new-rows.ts";
import { historyKeyOf, historyReasonKeyOf } from "#src/lib/console-history.ts";
import { didSomething, type HistoryEntry } from "#src/lib/console-organizers.ts";
import { isolate, translatorFor, type Translate } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** How many entries stand there before somebody asks for the rest. */
const FIRST = 8;

/** The reason beside an entry: a fixed takedown code in words, else the text an admin typed, in whatever language. */
function reasonOf(t: Translate, { action, reason }: HistoryEntry): ReactNode {
  if (reason === null) {
    return null;
  }
  const key = historyReasonKeyOf(action, reason);
  return (
    <span data-testid="history-reason">
      {t("console.history.reason")} {key === undefined ? isolate(reason) : t(key)}
    </span>
  );
}

/** Both names of something that got a new one, the old one first in reading order. */
export function Renamed({
  language,
  from,
  to,
}: Readonly<{ language: Language; from: string; to: string }>) {
  return (
    <>
      <bdi>{from}</bdi>
      {language === "ar" ? " ← " : " → "}
      <bdi>{to}</bdi>
    </>
  );
}

function Entry({
  language,
  entry,
  eventName,
}: Readonly<{
  language: Language;
  entry: HistoryEntry;
  eventName: string | null;
}>) {
  const t = translatorFor(language);
  const words = historyKeyOf(entry.action);
  return (
    <ListRow
      language={language}
      picture={<Moment at={entry.at} />}
      // An action a newer API added has no words yet: its stored name, a code.
      title={words === undefined ? entry.action : t(words)}
      facts={[
        entry.renamed === null ? null : <Renamed language={language} {...entry.renamed} />,
        reasonOf(t, entry),
        eventName,
        entry.bySupport ? t("console.organizer.bySupport") : null,
      ]}
    />
  );
}

/**
 * What was done with an organizer or an event, newest first (T-701). That an admin looked at it is not in it: the Admin
 * log keeps those. The first few stand there, the rest comes with one press.
 */
export function History({
  language,
  entries,
  eventNameOf = () => null,
  as = "h2",
}: Readonly<{
  language: Language;
  entries: readonly HistoryEntry[];
  /** The place of the days' headings in the page's outline: under the heading of a part, "h3". */
  as?: "h2" | "h3";
  /** The name of the event an entry is about, where the page is not about that one event. */
  eventNameOf?: (eventId: string) => string | null;
}>) {
  const t = translatorFor(language);
  const [all, setAll] = useState(false);
  const done = entries.filter(didSomething);
  const shown = all ? done : done.slice(0, FIRST);
  const { box, asked } = useNewRows(shown.length);
  if (done.length === 0) {
    return <StateView art="guide-sleep" title={t("console.organizer.noHistory")} />;
  }
  return (
    <div ref={box} className={styles.part}>
      <Days
        language={language}
        items={shown}
        momentOf={({ at }) => at}
        as={as}
        row={(entry) => (
          <Entry
            key={entry.id}
            language={language}
            entry={entry}
            eventName={entry.eventId === null ? null : eventNameOf(entry.eventId)}
          />
        )}
      />
      {shown.length === done.length ? null : (
        <div>
          <Button
            onClick={() => {
              asked();
              setAll(true);
            }}
          >
            {t("tickets.more")}
          </Button>
        </div>
      )}
    </div>
  );
}
