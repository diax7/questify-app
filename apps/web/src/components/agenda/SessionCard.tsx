"use client";

import { joinList, type Language, type TeamSession } from "@questify/shared";
import type { ReactNode } from "react";
import styles from "#src/components/agenda/agenda.module.css";
import { Clash, KindMark, Seats, titleIn } from "#src/components/agenda/SessionMark.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { phaseOf, type EventClock, type Timed } from "#src/lib/agenda-day.ts";
import { clashesOf, type Lane } from "#src/lib/agenda-lanes.ts";
import { PlaceLink } from "#src/ui/address.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";

/** What the day's two shapes, the wide board and the narrow line, both draw. */
export type DayProps = Readonly<{
  language: Language;
  day: string;
  clock: EventClock;
  /** Every session of the agenda: its places are the lanes. */
  sessions: readonly TeamSession[];
  /** Those of this day. */
  timed: readonly Timed[];
  /** The minute it is now, while the event is live and this is today; null at any other time. */
  now: number | null;
  /** The session whose drawer is open. */
  current: string | null;
  /** Nothing for an event that is only read. */
  hrefOf: ((session: TeamSession) => string) | undefined;
  /** Starts a session at a minute of this day, in a place; nothing for an event that is only read. */
  start: ((minute: number, lane: Lane | undefined) => void) | undefined;
}>;

/** What it is called; a press on it opens it. */
function Name({
  props: { language, hrefOf },
  session,
}: Readonly<{ props: DayProps; session: TeamSession }>) {
  const title = <bdi>{titleIn(session, language)}</bdi>;
  return hrefOf === undefined ? (
    <strong className={styles.title}>{title}</strong>
  ) : (
    <PlaceLink href={hrefOf(session)} className={styles.title}>
      {title}
    </PlaceLink>
  );
}

/** One session of a day: its kind, its name, how full it is and what is in its way. What runs now stands out. */
export function SessionCard({
  props,
  one,
  short = false,
  place = "",
  children,
}: Readonly<{
  props: DayProps;
  one: Timed;
  /** It is too low for more than one line. */
  short?: boolean;
  /** Its place, where only the lane around it shows it: said to whoever does not see that. */
  place?: string;
  /** What the shape of the day around it does not show: its times, or its place. */
  children: ReactNode;
}>) {
  const { language, now, sessions, current } = props;
  const t = useTranslator(language);
  const { session } = one;
  const phase = phaseOf(one, now);
  const said = [
    place,
    t(`sessions.page.kind.${session.kind}`),
    phase === "now" ? t("studio.home.now") : "",
  ];
  return (
    <article
      className={styles.card}
      data-phase={phase}
      data-current={session.id === current ? "" : undefined}
      data-short={short ? "" : undefined}
    >
      <KindMark kind={session.kind} />
      <div className={styles.words}>
        <Name props={props} session={session} />
        <span className={styles.about}>
          {children}
          <ScreenReaderOnly>
            {joinList(
              said.filter((word) => word !== ""),
              language,
            )}
          </ScreenReaderOnly>
          <Seats language={language} session={session} />
          <Clash
            language={language}
            others={clashesOf(
              session,
              sessions.filter(({ id }) => id !== session.id),
            )}
          />
        </span>
      </div>
    </article>
  );
}
