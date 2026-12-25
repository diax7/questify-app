"use client";

import {
  formatNumber,
  readinessSoonSchema,
  type Language,
  type ReadinessItem,
  type ReadinessSoonEvent,
  type ReadinessStatus,
} from "@questify/shared";
import { useId, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/console.module.css";
import { ReadinessCounts, ReadinessText, StatusMark } from "#src/components/ReadinessParts.tsx";
import { nameIn, underLine } from "#src/lib/console.ts";
import { clockOf } from "#src/lib/console-organizers.ts";
import { aheadText, isNear } from "#src/lib/console-today.ts";
import { translatorFor } from "#src/lib/language.ts";
import { byUrgency } from "#src/lib/readiness.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useNow } from "#src/lib/use-now.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Speaks = Readonly<{ language: Language }>;
type Soon = Speaks & Readonly<{ event: ReadinessSoonEvent }>;

const STATUSES: readonly ReadinessStatus[] = ["blocking", "warning", "done"];

export const readSoon = (body: unknown): readonly ReadinessSoonEvent[] | undefined =>
  readinessSoonSchema.safeParse(body).data?.events;

/** What is not done yet of an event's checklist, the needed first. */
const openOf = ({ readiness }: ReadinessSoonEvent): readonly ReadinessItem[] =>
  byUrgency(readiness.items).filter((item) => item.status !== "done");

function Checks({ language, items }: Speaks & Readonly<{ items: readonly ReadinessItem[] }>) {
  return (
    <ul className={styles.checks}>
      {items.map((item) => (
        <li key={item.key}>
          <ReadinessText language={language} item={item} />
        </li>
      ))}
    </ul>
  );
}

/** What an event still lacks of its owner's checklist: how much of each kind, then the open items. */
export function OpenItems({ language, event }: Soon) {
  const open = openOf(event);
  return (
    <>
      <ReadinessCounts language={language} counts={event.readiness.counts} />
      {open.length === 0 ? null : <Checks language={language} items={open} />}
    </>
  );
}

/** How much is needed, to check and ready, each in a column of its own. */
function Tally({ language, event }: Soon) {
  const t = translatorFor(language);
  return (
    <span className={styles.tally} data-testid="readiness-counts" data-event={event.id}>
      {STATUSES.map((status) => (
        <span key={status}>
          <StatusMark status={status} />
          {t("hq.fact", {
            name: t(`readiness.count.${status}`),
            value: formatNumber(event.readiness.counts[status], language),
          })}
        </span>
      ))}
    </span>
  );
}

/** One event: when it starts, how far its checklist is, and whether it waits for us. What is open unfolds under it. */
function EventRow({ language, event, now }: Soon & Readonly<{ now: number | null }>) {
  const t = translatorFor(language);
  const id = useId();
  const [opened, setOpened] = useState(false);
  const { startsAt, readiness } = event;
  const name = nameIn(event.name, language);
  const href = `/${language}/console/events/${event.id}`;
  const open = openOf(event);
  const way =
    open.length === 0 ? { href } : { opens: { id, opened, toggle: () => setOpened(!opened) } };
  return (
    <>
      <ListRow
        language={language}
        title={name}
        {...way}
        state={
          readiness.items.some(({ line }) => line === "activation.pending") ? (
            <Badge tone="warning">{t("readiness.line.activation.pending")}</Badge>
          ) : undefined
        }
        facts={[<Tally key="tally" language={language} event={event} />]}
        figure={
          now === null ? undefined : (
            <span className={isNear(startsAt, now) ? styles.late : undefined}>
              {aheadText(startsAt, now, language)}
            </span>
          )
        }
        quote={underLine(language, [
          t("console.readiness.starts", { date: clockOf(startsAt, language) }),
          event.organizer.name,
        ])}
      />
      {opened ? (
        <li id={id} className={styles.opened}>
          <Stack>
            <Checks language={language} items={open} />
            <div>
              <ButtonLink
                href={href}
                aria-label={t("liveOps.rowAction", { action: t("hq.openEvent"), name })}
              >
                {t("hq.openEvent")}
              </ButtonLink>
            </div>
          </Stack>
        </li>
      ) : null}
    </>
  );
}

/** The events that start within 14 days and are not live yet, the soonest first, each with what it lacks (T-618, FR-1845). */
export function ReadinessPage({ language }: Speaks) {
  const t = translatorFor(language);
  const now = useNow();
  const read = useConsoleRead("/v1/admin/readiness", readSoon);
  return (
    <Stack>
      <PageHeader title={t("console.readiness.title")} />
      <Answer language={language} read={read}>
        {(events) =>
          events.length === 0 ? (
            <StateView art="guide-sleep" title={t("console.readiness.empty")} />
          ) : (
            <div className={styles.soon}>
              <List label={t("console.readiness.title")}>
                {events.map((event) => (
                  <EventRow key={event.id} language={language} event={event} now={now} />
                ))}
              </List>
            </div>
          )
        }
      </Answer>
    </Stack>
  );
}
