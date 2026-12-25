"use client";

import { formatNumber, type Language, type LedgerLine, type PlayerRecord } from "@questify/shared";
import { useState } from "react";
import styles from "#src/components/console/console.module.css";
import { Moment } from "#src/components/console/Days.tsx";
import { GrowingRows } from "#src/components/console/GrowingRows.tsx";
import { nameIn } from "#src/lib/console.ts";
import { codeLabel, ledgerPath, readLedger } from "#src/lib/console-players.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsolePages, type RowsPage } from "#src/lib/use-console-pages.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { Select } from "#src/ui/Field.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { StateView } from "#src/ui/StateView.tsx";

function readPage(body: unknown): RowsPage<LedgerLine, number> | undefined {
  const page = readLedger(body);
  return page === undefined ? undefined : { rows: page.entries, next: page.nextCursor };
}

/** One entry: when, what it was for, who made it as a kind only, and how many points. */
function Entry({
  language,
  line,
  event,
}: Readonly<{ language: Language; line: LedgerLine; event: string | null }>) {
  const t = translatorFor(language);
  const kind = codeLabel(t, "console.player.kind", line.kind);
  const about = line.quest ?? line.reward;
  const name = about === null ? "" : nameIn(about, language);
  return (
    <ListRow
      language={language}
      picture={<Moment at={line.at} />}
      title={name === "" ? kind : name}
      state={
        line.rehearsal ? (
          <Badge tone="info">{t("console.player.ledger.rehearsal")}</Badge>
        ) : undefined
      }
      facts={[name === "" ? null : kind, event, codeLabel(t, "console.player.actor", line.actor)]}
      figure={
        <strong dir="ltr">
          {line.score > 0 ? "+" : ""}
          {formatNumber(line.score, language)}
        </strong>
      }
    />
  );
}

/**
 * The player's points record (FR-1774), newest first, for all their events or one. Every page of it is kept in the Admin
 * log, so it is read only here, and more comes only when somebody asks.
 */
export function PlayerPoints({
  language,
  playerId,
  events,
}: Readonly<{ language: Language; playerId: string; events: PlayerRecord["events"] }>) {
  const t = translatorFor(language);
  const [eventId, setEventId] = useState("");
  const list = useConsolePages<LedgerLine, number>(
    (before) => ledgerPath(playerId, { eventId: eventId === "" ? null : eventId, before }),
    readPage,
  );
  const nameOf = (id: string) => {
    const event = events.find((one) => one.eventId === id)?.event;
    return event === undefined ? null : nameIn(event, language);
  };
  return (
    <>
      {events.length < 2 ? null : (
        <div className={styles.short}>
          <Select
            aria-label={t("console.player.ledger.event")}
            value={eventId}
            onChange={(chosen) => setEventId(chosen.target.value)}
          >
            <option value="">{t("console.player.ledger.all")}</option>
            {events.map((one) => (
              <option key={one.eventId} value={one.eventId}>
                {nameIn(one.event, language)}
              </option>
            ))}
          </Select>
        </div>
      )}
      <GrowingRows
        language={language}
        list={list}
        momentOf={({ at }) => at}
        empty={<StateView art="guide-sleep" title={t("console.player.ledger.none")} />}
        row={(line) => (
          <Entry
            key={line.id}
            language={language}
            line={line}
            event={events.length > 1 && eventId === "" ? nameOf(line.eventId) : null}
          />
        )}
      />
    </>
  );
}
