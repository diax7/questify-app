"use client";

import {
  EXPEDITION,
  ON_COVER,
  formatEventTime,
  formatNumber,
  joinList,
  type Language,
  type TeamSponsor,
} from "@questify/shared";
import { useState, type CSSProperties, type ReactNode } from "react";
import { EventCover } from "#src/components/event/EventCover.tsx";
import { useTeamImageSrc } from "#src/components/ImageField.tsx";
import { useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { EventCourse } from "#src/components/report/EventCourse.tsx";
import styles from "#src/components/report/report.module.css";
import { useTold } from "#src/components/report/use-told.ts";
import { RewardPicture } from "#src/components/rewards/RewardPicture.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { WEB_ART } from "#src/lib/art-names.ts";
import { clockIn, dateIn } from "#src/lib/clock.ts";
import { directionOf } from "#src/lib/language.ts";
import { textFor } from "#src/lib/quests.ts";
import type { Paper, Sources } from "#src/lib/report-sheet.ts";
import type { Brought } from "#src/lib/report-sponsors.ts";
import { daysText } from "#src/lib/spans.ts";
import { sponsorName } from "#src/lib/sponsors.ts";
import { drawnOf, type Told } from "#src/lib/told.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Badge } from "#src/ui/Feedback.tsx";

type Report = Sources["report"];

/** What every part of a sheet knows: its own language, which need not be the page's. */
type Part = Readonly<{ language: Language; report: Report }>;

/** The words on the event's picture are written as on its card in the dashboard, with the same night under them. */
const COVER_COLOURS = {
  "--on-cover": ON_COVER.ink,
  "--on-cover-label": ON_COVER.label,
  "--under-words": `color-mix(in srgb, ${ON_COVER.ground} ${ON_COVER.thick * 100}%, transparent)`,
} as CSSProperties;

/** A name this long is set smaller, so three lines hold the longest one there is. */
const LONG_NAME = 34;

/** A picture its organizer uploaded; nothing in its place when it cannot be had. */
function Uploaded({
  image,
  alt,
  instead = null,
}: Readonly<{ image: string | null | undefined; alt: string; instead?: ReactNode }>) {
  const src = useTeamImageSrc(image);
  const [lost, setLost] = useState<string | null>(null);
  return src === null || lost === src ? (
    instead
  ) : (
    <img src={src} alt={alt} referrerPolicy="no-referrer" onError={() => setLost(src)} />
  );
}

/** The days of the event, and while it still runs the moment up to which its numbers go. */
function Days({ language, report, runs }: Part & Readonly<{ runs: boolean }>) {
  const t = useTranslator(language);
  const { startsAt, endsAt, zone } = report.event;
  const now = new Date(report.generatedAt);
  return (
    <p className={styles.when}>
      {startsAt === null || endsAt === null ? null : (
        <span>{daysText({ startsAt, endsAt, timezone: zone }, language)}</span>
      )}
      {runs ? (
        <span>
          {t("office.through", {
            moment: `${dateIn(now, zone, language)} · ${clockIn(now, zone)}`,
          })}
        </span>
      ) : null}
    </p>
  );
}

/** Who made it, its name and its days. */
function Titles({
  language,
  report,
  organizer,
  runs,
}: Part & Readonly<{ organizer: string; runs: boolean }>) {
  const words = textFor(report.event.name, language);
  return (
    <div>
      <p className={styles.organizer}>
        <bdi>{organizer}</bdi>
      </p>
      <h2 data-long={words.length > LONG_NAME ? "" : undefined}>
        <bdi>{words}</bdi>
      </h2>
      <Days language={language} report={report} runs={runs} />
    </div>
  );
}

/** The event's picture, and on it its logo and its name. */
function Cover({
  language,
  report,
  organizer,
  runs,
}: Part & Readonly<{ organizer: string; runs: boolean }>) {
  const t = useTranslator(language);
  const info = useEventInfo();
  return (
    <header className={styles.cover} style={COVER_COLOURS}>
      {info === null ? null : (
        <EventCover
          organizerId={info.organizerId}
          eventId={info.eventId}
          name={report.event.name}
          banner={info.facts?.banner}
        />
      )}
      {report.rehearsal ? (
        <span className={styles.rehearsal}>
          <Badge>{t("rehearsal.badge")}</Badge>
        </span>
      ) : null}
      <div className={styles.title}>
        <span className={styles.logo}>
          <Uploaded image={info?.facts?.logo} alt="" />
        </span>
        <Titles language={language} report={report} organizer={organizer} runs={runs} />
      </div>
    </header>
  );
}

/** The room a share takes beside its number, in digits of that number. */
const SHARE = 3;

/** The four numbers a sponsor asks for: what was done stands first and largest, then the people it was done by. */
function Numbers({ language, paper }: Readonly<{ language: Language; paper: Paper }>) {
  const t = useTranslator(language);
  const told = useTold(language);
  const { done, collected, people } = paper;
  const figures: readonly Readonly<{ label: string; value: string; percent?: number | null }>[] = [
    { label: t("studio.done"), value: told(done) },
    { label: t("studio.joined"), value: told(people.joined) },
    { label: t("office.tookPart"), value: told(people.tookPart), percent: people.percent },
    { label: t("office.prizesCollected"), value: told(collected) },
  ];
  const longest = Math.max(
    ...figures.map(({ value, percent = null }) => value.length + (percent === null ? 0 : SHARE)),
  );
  return (
    <dl className={styles.numbers} style={{ "--longest": longest } as CSSProperties}>
      {figures.map(({ label, value, percent = null }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <bdi>{value}</bdi>
            {percent === null ? null : (
              <small>
                <bdi dir="ltr">{formatNumber(percent, language)}%</bdi>
              </small>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * One of a short list: its picture, its name, and how many, over a bar that compares it with the first. A number that is
 * not told has no bar, and no empty one either: that would say "none".
 */
function Line({
  language,
  picture,
  name,
  count,
  most,
}: Readonly<{
  language: Language;
  picture: ReactNode;
  name: string;
  count: Told;
  most: number;
}>) {
  const told = useTold(language);
  const drawn = drawnOf(count);
  return (
    <li className={styles.row}>
      {picture}
      <span className={styles.rowName}>
        <bdi>{name}</bdi>
      </span>
      {drawn === null ? <span>{told(count)}</span> : <strong>{told(count)}</strong>}
      {drawn === null ? null : (
        <span className={styles.bar} aria-hidden="true">
          <span style={{ inlineSize: `${(drawn / most) * 100}%` }} />
        </span>
      )}
    </li>
  );
}

const mostOf = (rows: readonly Readonly<{ count: Told }>[]): number =>
  Math.max(1, ...rows.map(({ count }) => drawnOf(count) ?? 0));

/** The size of a picture in a short list, on paper about nine millimetres. */
const PICTURE = 34;

/** What people did most, and what they took home. */
function Lists({ language, paper }: Readonly<{ language: Language; paper: Paper }>) {
  const t = useTranslator(language);
  const { course, mostDone, prizes } = paper;
  return mostDone.length === 0 && prizes.length === 0 ? null : (
    <div className={styles.lists} data-alone={course === null ? "" : undefined}>
      {mostDone.length === 0 ? null : (
        <section>
          <h3>{t("office.mostDone")}</h3>
          <ol>
            {mostDone.map(({ id, name, count, art }) => (
              <Line
                key={id}
                language={language}
                picture={<ArtImage src={WEB_ART[art]} width={PICTURE} height={PICTURE} />}
                name={textFor(name, language)}
                count={count}
                most={mostOf(mostDone)}
              />
            ))}
          </ol>
        </section>
      )}
      {prizes.length === 0 ? null : (
        <section data-tone="brass">
          <h3>{t("office.prizesCollected")}</h3>
          <ol>
            {prizes.map(({ id, reward, count }) => (
              <Line
                key={id}
                language={language}
                picture={<RewardPicture reward={reward} size={PICTURE} />}
                name={textFor(reward.name, language)}
                count={count}
                most={mostOf(prizes)}
              />
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

/** The prizes of the first ranks, by their names alone: who won them is nobody's here. Then until when they can be had. */
function RankPrizes({ language, report, paper }: Part & Readonly<{ paper: Paper }>) {
  const t = useTranslator(language);
  const { collectBy } = paper;
  const names = paper.rankPrizes.map((name) => textFor(name, language));
  return names.length === 0 ? null : (
    <section className={styles.ranks}>
      <ArtImage src={WEB_ART.trophy} width={PICTURE} height={PICTURE} />
      <h3>{t("prizes.title")}</h3>
      <p>{joinList(names, language)}</p>
      {collectBy === null ? null : (
        <strong>
          {t("office.collectBy", {
            date: dateIn(new Date(collectBy), report.event.zone, language),
          })}
        </strong>
      )}
    </section>
  );
}

/** Up to this many sponsors share one line, so their logos are shown larger; more than one line holds stand in two. */
const FEW = 4;
const IN_A_LINE = 5;
const columnsFor = (marks: number): number => (marks <= IN_A_LINE ? marks : Math.ceil(marks / 2));

/** Under a sponsor's logo: what it is linked to, and what came of that; where nothing did, its name alone. */
function Result({ language, brought }: Readonly<{ language: Language; brought: Brought }>) {
  const t = useTranslator(language);
  const told = useTold(language);
  const { names, completions, collected, received } = brought;
  const results = (
    [
      ["office.completions", completions],
      ["office.collectedCount", collected],
      ["office.recipients", received],
    ] as const
  ).flatMap(([says, count]) =>
    count === null || count === 0 ? [] : t(says, { count: told(count) }),
  );
  return (
    <>
      <p>
        {joinList(
          names.map((name) => textFor(name, language)),
          language,
        )}
      </p>
      <small>
        {results.map((words) => (
          <span key={words}>{words}</span>
        ))}
      </small>
    </>
  );
}

/** Everybody who made it possible: by their logo, or by their name where there is none, with what they brought. */
function Sponsors({ language, paper }: Readonly<{ language: Language; paper: Paper }>) {
  const t = useTranslator(language);
  const { marks, names } = paper.thanks;
  const nameOf = (sponsor: TeamSponsor) => sponsorName(sponsor, language);
  return marks.length === 0 ? null : (
    <section className={styles.thanks}>
      <h3>{t("office.thanks")}</h3>
      <ul
        data-few={marks.length <= FEW ? "" : undefined}
        style={{ "--columns": columnsFor(marks.length) } as CSSProperties}
      >
        {marks.map(({ sponsor, brought }) => (
          <li key={sponsor.id}>
            <div>
              <Uploaded
                image={sponsor.logo}
                alt={nameOf(sponsor)}
                instead={<strong dir="auto">{nameOf(sponsor)}</strong>}
              />
            </div>
            {brought === null ? null : <Result language={language} brought={brought} />}
          </li>
        ))}
      </ul>
      {names.length === 0 ? null : <p>{joinList(names.map(nameOf), language)}</p>}
    </section>
  );
}

/** What the paper is, and the moment its numbers are from. */
export function Foot({ language, report }: Part) {
  const t = useTranslator(language);
  return (
    <footer className={styles.foot}>
      <span>
        {t("report.title")} ·{" "}
        {formatEventTime(new Date(report.generatedAt), report.event.zone, language)}
      </span>
      <span className={styles.brand} dir="ltr">
        <ArtImage src={WEB_ART.mark} width={18} height={18} />
        {EXPEDITION.name}
      </span>
    </footer>
  );
}

/**
 * The whole event on one sheet of A4 (FR-1208): its picture and logo, four numbers, how it went, what people did most,
 * what they took home, and its sponsors with what they brought. Nobody who played is on it, so an organizer can hand it to
 * anyone.
 */
export function FirstSheet({
  language,
  report,
  paper,
  organizer,
}: Part & Readonly<{ paper: Paper; organizer: string }>) {
  return (
    <article
      className={styles.sheet}
      lang={language}
      dir={directionOf(language)}
      aria-label={textFor(report.event.name, language)}
    >
      <Cover language={language} report={report} organizer={organizer} runs={paper.runs} />
      <Numbers language={language} paper={paper} />
      {paper.course === null ? null : <EventCourse language={language} course={paper.course} />}
      <Lists language={language} paper={paper} />
      <RankPrizes language={language} report={report} paper={paper} />
      <Sponsors language={language} paper={paper} />
      <Foot language={language} report={report} />
    </article>
  );
}
