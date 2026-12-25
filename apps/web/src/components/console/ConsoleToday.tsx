"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useOverview } from "#src/components/console/ConsoleScope.tsx";
import {
  LiveEvents,
  RecentActions,
  StartingSoon,
  SystemStates,
} from "#src/components/console/ConsoleTodayParts.tsx";
import styles from "#src/components/console/today.module.css";
import { agoText, minutesSince } from "#src/lib/ago.ts";
import { clockIn } from "#src/lib/clock.ts";
import { QUEUE_PLACES } from "#src/lib/console-nav.ts";
import { SAUDI_ZONE } from "#src/lib/console-questify.ts";
import { dueText } from "#src/lib/console-reports.ts";
import {
  QUEUE_NAMES,
  aheadText,
  queuesOf,
  systemText,
  type QueueFact,
  type QueueLine,
  type TodayAnswer,
} from "#src/lib/console-today.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useNow } from "#src/lib/use-now.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Badge, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { Late } from "#src/ui/Late.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { SubHeading } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** What is known when a part is drawn: everybody's language, the day, and the time on this device. */
type Day = Readonly<{ language: Language; today: TodayAnswer; now: number }>;

function factText({ kind, at }: QueueFact, now: number, language: Language): string {
  const t = translatorFor(language);
  if (kind === "overdue") {
    return dueText(at, now, language).text;
  }
  return kind === "oldest"
    ? t("hq.oldest", { time: agoText(minutesSince(at, now), language) })
    : t("hq.next", { time: aheadText(at, now, language) });
}

/**
 * One queue: how many wait, its name and the one fact that says how pressing it is. One with nothing in it says 0 and
 * stays quiet; one the server could not read says so.
 */
function Queue({
  language,
  now,
  line: { queue, count, urgent, fact },
}: Readonly<{ language: Language; now: number; line: QueueLine }>) {
  const t = translatorFor(language);
  const says = count === null ? t("state.failed") : fact && factText(fact, now, language);
  return (
    <li>
      <AppLink
        className={styles.tile}
        href={`/${language}/console/${QUEUE_PLACES[queue]}`}
        data-quiet={count === 0 ? "" : undefined}
      >
        <strong className={styles.number}>
          {count === null ? <Icon name="alert" /> : formatNumber(count, language)}
        </strong>
        <span className={styles.words}>
          <span className={styles.name}>
            <strong>{t(QUEUE_NAMES[queue])}</strong>
            {urgent ? <Badge tone="danger">{t("console.reports.urgent")}</Badge> : null}
          </span>
          {says === null ? null : <span className={styles.fact}>{says}</span>}
        </span>
      </AppLink>
    </li>
  );
}

/** That something in the system is not in order, over everything else on a phone, where its card is far below. */
function SystemLine({ language, today }: Omit<Day, "now">) {
  const t = translatorFor(language);
  const value = systemText(today.health, language);
  return value === null ? null : (
    <AppLink className={styles.system} href={`/${language}/console/health`}>
      <Icon name="alert" />
      {t("hq.fact", { name: t("hq.group.system"), value })}
      <Icon name="next" mirror />
    </AppLink>
  );
}

function Needs({ language, today, now }: Day) {
  const t = translatorFor(language);
  const queues = queuesOf(today);
  return (
    <section className={styles.needs} aria-labelledby="needs-title">
      <SystemLine language={language} today={today} />
      <SubHeading as="h2" id="needs-title">
        {t("hq.needs")}
      </SubHeading>
      {queues.every(({ count }) => count === 0) ? (
        <StateView art="guide-sleep" title={t("hq.clear")} />
      ) : (
        <ul className={styles.tiles}>
          {queues.map((line) => (
            <Queue key={line.queue} language={language} now={now} line={line} />
          ))}
        </ul>
      )}
    </section>
  );
}

const TILES = Object.keys(QUEUE_NAMES);
const CARDS = [
  ["live", "soon"],
  ["system", "recent"],
] as const;

/** The day while it is on the way, in the size it will have. */
function Waiting({ language }: Readonly<{ language: Language }>) {
  return (
    <div role="status" className={styles.waits}>
      <ScreenReaderOnly>{translatorFor(language)("common.loading")}</ScreenReaderOnly>
      <div className={styles.needs} aria-hidden="true">
        <span className={styles.boneTitle} />
        <div className={styles.tiles}>
          {TILES.map((one) => (
            <span key={one} className={styles.boneTile} />
          ))}
        </div>
      </div>
      <div className={styles.day} aria-hidden="true">
        <div className={styles.board}>
          {CARDS.map((column) => (
            <div key={column[0]}>
              {column.map((one) => (
                <span key={one} className={styles.boneCard} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Today({ language }: Readonly<{ language: Language }>) {
  const { state, reload } = useOverview();
  const now = useNow();
  const retry = () => void reload();
  if (state.kind === "loading" || now === null) {
    return <Waiting language={language} />;
  }
  const today = state.kind === "ready" ? state.value.today : null;
  if (state.kind === "failed" || today === null) {
    return <Failed language={language} retry={retry} />;
  }
  const day = { language, today, now, retry };
  return (
    <>
      {state.late ? (
        <Late language={language} time={clockIn(state.at, SAUDI_ZONE)} retry={retry} />
      ) : null}
      <Needs language={language} today={today} now={now} />
      <div className={styles.day}>
        <div className={styles.board}>
          <div>
            <LiveEvents {...day} />
            <StartingSoon {...day} />
          </div>
          <div>
            <SystemStates {...day} />
            <RecentActions {...day} />
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * The console's first page (CP7): what waits, what is live, whether anything is wrong, what was done last and what
 * starts next, on one screen. It is one answer, read again every minute while somebody looks (`ConsoleScope`).
 */
export function ConsoleToday({ language }: Readonly<{ language: Language }>) {
  return (
    <>
      <PageHeader title={translatorFor(language)("hq.today")} />
      <Today language={language} />
    </>
  );
}
