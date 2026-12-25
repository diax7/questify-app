"use client";

import styles from "#src/components/agenda/agenda.module.css";
import { SessionCard, type DayProps } from "#src/components/agenda/SessionCard.tsx";
import { Times, nameIn } from "#src/components/agenda/SessionMark.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { clockAt, stopsOf, type Span, type Timed } from "#src/lib/agenda-day.ts";
import { placeOf } from "#src/lib/agenda-lanes.ts";
import { Icon } from "#src/ui/Icon.tsx";

/** One session on the line: its times at the side, its name and its place. */
function Stop({ props, one }: Readonly<{ props: DayProps; one: Timed }>) {
  const { language } = props;
  const t = useTranslator(language);
  return (
    <li className={styles.stop}>
      <span className={styles.when} dir="ltr">
        <strong>{clockAt(one.from)}</strong>
        <span>{clockAt(one.to)}</span>
      </span>
      <SessionCard props={props} one={one}>
        <bdi>{nameIn(placeOf(one.session), language) || t("program.agenda.noPlace")}</bdi>
      </SessionCard>
    </li>
  );
}

/** Time in which nothing happens: seen as that, and a press fills it. */
function Gap({
  props: { language, start },
  gap: { from, to },
}: Readonly<{ props: DayProps; gap: Span }>) {
  const t = useTranslator(language);
  return (
    <li className={styles.gap}>
      {start === undefined ? (
        <span>{t("program.agenda.free", { from: clockAt(from), to: clockAt(to) })}</span>
      ) : (
        <button type="button" onClick={() => start(from, undefined)}>
          <Icon name="plus" />
          <span>
            {t("studio.empty.agenda.action")} · <Times from={from} to={to} />
          </span>
        </button>
      )}
    </li>
  );
}

/** One day of the agenda on a narrow page: one line, in the order of the evening, with every gap in its place. */
export function DayLine(props: DayProps) {
  const { timed, day, clock } = props;
  return (
    <ol className={styles.line}>
      {stopsOf(timed, day, clock).map((stop) =>
        stop.kind === "session" ? (
          <Stop key={stop.timed.session.id} props={props} one={stop.timed} />
        ) : (
          <Gap key={`gap ${stop.gap.from}`} props={props} gap={stop.gap} />
        ),
      )}
    </ol>
  );
}
