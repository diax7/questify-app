"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useEffect, type ReactNode } from "react";
import styles from "#src/components/console/today.module.css";
import { clockIn } from "#src/lib/clock.ts";
import { WEB_ART } from "#src/lib/art-names.ts";
import { nameIn } from "#src/lib/console.ts";
import { historyKeyOf } from "#src/lib/console-history.ts";
import { worstFirst } from "#src/lib/console-platform.ts";
import { SAUDI_ZONE } from "#src/lib/console-questify.ts";
import { aheadText, momentText, oldSince, type TodayAnswer } from "#src/lib/console-today.ts";
import { translatorFor } from "#src/lib/language.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Meter } from "#src/ui/Feedback.tsx";
import { Icon, type IconName } from "#src/ui/Icon.tsx";
import { Section } from "#src/ui/Section.tsx";
import { TextLink } from "#src/ui/Text.tsx";

type Day = Readonly<{ language: Language; today: TodayAnswer; now: number; retry: () => void }>;
type LiveEvent = NonNullable<TodayAnswer["live"]>[number];

/**
 * One of the day's four cards: its rows, one line when there are none, or that the server could not read them, which is
 * never taken for none. `all` leads to the page that shows the rest; `old` is when the server last read what it says.
 */
function Panel<Row>({
  language,
  title,
  titleId,
  all,
  rows,
  none,
  old = null,
  retry,
  children,
}: Readonly<{
  language: Language;
  title: string;
  titleId?: string;
  all?: string;
  rows: readonly Row[] | undefined;
  none?: string;
  old?: string | null;
  retry: () => void;
  children: (rows: readonly Row[]) => ReactNode;
}>) {
  const t = translatorFor(language);
  const said = () => {
    if (rows === undefined) {
      return (
        <p className={styles.none}>
          {t("state.failed")}
          <Button size="sm" aria-label={`${t("common.retry")}: ${title}`} onClick={retry}>
            {t("common.retry")}
          </Button>
        </p>
      );
    }
    return rows.length === 0 ? <p className={styles.none}>{none}</p> : children(rows);
  };
  return (
    <Section
      title={title}
      {...(titleId === undefined ? {} : { titleId })}
      look="sub"
      actions={
        all === undefined ? undefined : (
          <TextLink
            href={`/${language}/console/${all}`}
            aria-label={`${t("studio.list.all")}: ${title}`}
          >
            {t("studio.list.all")}
          </TextLink>
        )
      }
    >
      {old === null ? null : (
        <p className={styles.fact}>
          {t("studio.state.updated", { time: clockIn(new Date(old), SAUDI_ZONE) })}
        </p>
      )}
      {said()}
    </Section>
  );
}

const eventHref = (language: Language, id: string): string => `/${language}/console/events/${id}`;

/** How many play in an event, and how full it is when it has a limit. */
function PlayersCell({ language, event }: Readonly<{ language: Language; event: LiveEvent }>) {
  const { players, limit } = event;
  const count = formatNumber(players, language);
  if (limit === null) {
    return count;
  }
  return (
    <>
      {translatorFor(language)("hq.players", { count, limit: formatNumber(limit, language) })}
      <Meter share={Math.min(1, players / Math.max(1, limit))} />
    </>
  );
}

/** When it ends or starts. One that should have been by now stands out, with the moment it was due. */
function Due({
  language,
  at,
  now,
  children,
}: Readonly<{ language: Language; at: string; now: number; children: string }>) {
  const late = Date.parse(at) <= now;
  return (
    <time dateTime={at} className={late ? styles.late : undefined}>
      {late
        ? translatorFor(language)("hq.since", { time: momentText(at, now, language) })
        : children}
    </time>
  );
}

/** A number of a table, behind its column's name where a phone has no column for it. */
function Amount({ says, children }: Readonly<{ says: string; children: ReactNode }>) {
  return (
    <td>
      <span className={styles.says} aria-hidden="true">
        {says}
      </span>
      {children}
    </td>
  );
}

/**
 * A table of the day: an event in each row, then columns of the same width in every card. On a phone a row is the name
 * and when, with the number under them.
 */
function DayTable({
  heads,
  children,
}: Readonly<{ heads: readonly Readonly<{ says: string; wide?: true }>[]; children: ReactNode }>) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          {heads.map(({ says, wide }) => (
            <th key={says} scope="col" className={wide === true ? styles.wide : undefined}>
              {says}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

function LiveRow({
  language,
  now,
  event,
}: Readonly<{ language: Language; now: number; event: LiveEvent }>) {
  const { endsAt } = event;
  return (
    <tr>
      <th scope="row">
        <span className={styles.live}>
          <ArtImage src={WEB_ART["lantern-lit"]} width={24} height={24} />
          <span>
            <AppLink className={styles.open} href={eventHref(language, event.id)}>
              {nameIn(event.name, language)}
            </AppLink>
            <span className={styles.fact}>{event.organizer.name}</span>
          </span>
        </span>
      </th>
      <Amount says={translatorFor(language)("console.usage.players")}>
        <PlayersCell language={language} event={event} />
      </Amount>
      <td className={styles.wide}>{formatNumber(event.entriesHour, language)}</td>
      <td>
        {endsAt === null ? null : (
          <Due language={language} at={endsAt} now={now}>
            {momentText(endsAt, now, language)}
          </Due>
        )}
      </td>
    </tr>
  );
}

/** The place of what is live in this page's address: Health leads there. */
export const LIVE_NOW = "live-now";

/** Whoever came for what is live stands at it as soon as it is there, which is after the page itself. */
function useWayToLive(): void {
  useEffect(() => {
    const title =
      window.location.hash === `#${LIVE_NOW}` ? document.getElementById(LIVE_NOW) : null;
    if (title !== null) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: "center" });
    }
  }, []);
}

/** The events that run now, the busiest hour first: how full, how lively, and until when. */
export function LiveEvents({ language, today, now, retry }: Day) {
  const t = translatorFor(language);
  useWayToLive();
  const { live, liveTotal = 0 } = today;
  const more = live !== undefined && liveTotal > live.length;
  return (
    <Panel
      language={language}
      title={more ? `${t("hq.live")}: ${formatNumber(liveTotal, language)}` : t("hq.live")}
      titleId={LIVE_NOW}
      {...(more ? { all: "usage" } : {})}
      rows={live}
      none={t("hq.noLive")}
      old={oldSince(today, "live")}
      retry={retry}
    >
      {(events) => (
        <DayTable
          heads={[
            { says: t("console.player.ledger.event") },
            { says: t("console.usage.players") },
            { says: t("hq.lastHour"), wide: true },
            { says: t("events.field.endsAt") },
          ]}
        >
          {events.map((event) => (
            <LiveRow key={event.id} language={language} now={now} event={event} />
          ))}
        </DayTable>
      )}
    </Panel>
  );
}

/** What starts next, and how much of its checklist is still open. */
export function StartingSoon({ language, today, now, retry }: Day) {
  const t = translatorFor(language);
  return (
    <Panel
      language={language}
      title={t("hq.soon")}
      all="readiness"
      rows={today.soon}
      none={t("hq.noSoon")}
      old={oldSince(today, "soon")}
      retry={retry}
    >
      {(events) => (
        <DayTable
          heads={[
            { says: t("console.player.ledger.event") },
            { says: t("hq.left") },
            { says: t("events.field.startsAt") },
          ]}
        >
          {events.map((event) => (
            <tr key={event.id}>
              <th scope="row">
                <AppLink className={styles.open} href={eventHref(language, event.id)}>
                  {nameIn(event.name, language)}
                </AppLink>
              </th>
              <Amount says={t("hq.left")}>{formatNumber(event.open, language)}</Amount>
              <td>
                <Due language={language} at={event.startsAt} now={now}>
                  {aheadText(event.startsAt, now, language)}
                </Due>
              </td>
            </tr>
          ))}
        </DayTable>
      )}
    </Panel>
  );
}

type Health = NonNullable<TodayAnswer["health"]>[number];

const STATE_ICONS: Readonly<Record<Health["state"], IconName>> = {
  ok: "check",
  warning: "alert",
  down: "blocked",
};

/** One part of the system. What is not in order leads to the page that says why. */
function SystemLine({
  language,
  part: { key, state },
}: Readonly<{ language: Language; part: Health }>) {
  const t = translatorFor(language);
  const name = t(`console.health.tile.${key}`);
  const says = t(`hq.state.${state}`);
  return (
    <li className={styles.line} data-state={state}>
      <Icon name={STATE_ICONS[state]} />
      <span>{name}</span>
      {state === "ok" ? (
        <span className={styles.end}>{says}</span>
      ) : (
        <AppLink
          className={`${styles.open} ${styles.end}`}
          href={`/${language}/console/health`}
          aria-label={`${name}: ${says}`}
        >
          {says}
        </AppLink>
      )}
    </li>
  );
}

export function SystemStates({ language, today, retry }: Day) {
  return (
    <Panel
      language={language}
      title={translatorFor(language)("hq.system")}
      rows={today.health}
      old={oldSince(today, "health")}
      retry={retry}
    >
      {(parts) => (
        <ul className={styles.lines}>
          {worstFirst(parts).map((part) => (
            <SystemLine key={part.key} language={language} part={part} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

type Action = TodayAnswer["activity"][number];

/** What an action was about: its event, else its organizer, as the way to its page. */
function About({
  language,
  action: { event, organizer },
}: Readonly<{ language: Language; action: Action }>) {
  if (event !== null) {
    return (
      <AppLink className={styles.open} href={eventHref(language, event.id)}>
        {nameIn(event.name, language)}
      </AppLink>
    );
  }
  return organizer === null ? null : (
    <AppLink className={styles.open} href={`/${language}/console/organizers/${organizer.id}`}>
      {organizer.name}
    </AppLink>
  );
}

/** What admins did last, never who: that stands in the Admin log, which keeps a record of who reads it. */
export function RecentActions({ language, today, now, retry }: Day) {
  const t = translatorFor(language);
  return (
    <Panel
      language={language}
      title={t("hq.recent")}
      all="activity"
      rows={today.activity}
      none={t("hq.noLog")}
      retry={retry}
    >
      {(actions) => (
        <ol className={styles.lines} data-list="recent">
          {actions.map((action) => {
            const key = historyKeyOf(action.action);
            return (
              <li key={action.id} className={styles.line}>
                <span>
                  <strong>{key === undefined ? action.action : t(key)}</strong>
                  <About language={language} action={action} />
                </span>
                <time className={styles.end} dateTime={action.at}>
                  {momentText(action.at, now, language)}
                </time>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
