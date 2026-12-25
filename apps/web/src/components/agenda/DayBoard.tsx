"use client";

import type { Language } from "@questify/shared";
import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import styles from "#src/components/agenda/agenda.module.css";
import { SessionCard, type DayProps } from "#src/components/agenda/SessionCard.tsx";
import { Times, nameIn } from "#src/components/agenda/SessionMark.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  clockAt,
  depthOf,
  drawnHours,
  emptyPlaces,
  hoursOf,
  momentOf,
  openOn,
  stretchesOf,
  type Span,
  type Stretch,
  type Timed,
} from "#src/lib/agenda-day.ts";
import { columnsOf, laneOf, lanesOf, type Beside, type Lane } from "#src/lib/agenda-lanes.ts";
import { Icon } from "#src/ui/Icon.tsx";

/** Where something stands on the board, as its style says it. */
const at = (values: Readonly<Record<string, number>>): CSSProperties =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [`--${name}`, value]));

/** Up to this long a session has room for one line, and from an hour on for a second one of its title. */
const ONE_LINE = 40;
const TWO_LINES = 60;
const THREE_LINES = 90;
const linesOf = ({ from, to }: Span): number =>
  to - from >= THREE_LINES ? 3 : to - from >= TWO_LINES ? 2 : 1;

/** One session in its lane: as high as it is long. */
function Block({
  props,
  one,
  stretches,
  lanes,
  beside = { column: 0, columns: 1 },
}: Readonly<{
  props: DayProps;
  one: Timed;
  stretches: readonly Stretch[];
  lanes: readonly Lane[];
  beside: Beside | undefined;
}>) {
  const { from, to } = one;
  const lane = laneOf(lanes, one.session);
  const place = lanes[lane];
  const top = depthOf(stretches, from);
  const long = depthOf(stretches, to, true) - top;
  return (
    <li
      className={styles.block}
      style={at({ at: top, long, lane, ...beside, lines: linesOf(one) })}
    >
      <SessionCard
        props={props}
        one={one}
        short={to - from <= ONE_LINE}
        place={place === undefined ? "" : nameIn(place, props.language)}
      >
        <Times from={from} to={to} />
      </SessionCard>
    </li>
  );
}

/** An empty place of the board: its lane, and from when until when. */
type Empty = Span & Readonly<{ lane: number }>;

/** The step an arrow makes from one empty place to the next: down and up the hours, or over to another lane. */
function neighbour(
  empty: readonly Empty[],
  here: Empty,
  key: string,
  rtl: boolean,
): Empty | undefined {
  const side = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 }[key];
  if (side !== undefined) {
    const lane = empty
      .filter((one) => (one.lane - here.lane) * side > 0)
      .reduce<number | undefined>(
        (near, one) =>
          near === undefined || Math.abs(one.lane - here.lane) < Math.abs(near - here.lane)
            ? one.lane
            : near,
        undefined,
      );
    return empty
      .filter((one) => one.lane === lane)
      .toSorted(
        (one, other) => Math.abs(one.from - here.from) - Math.abs(other.from - here.from),
      )[0];
  }
  const own = empty.filter((one) => one.lane === here.lane);
  const step = { ArrowUp: -1, ArrowDown: 1 }[key];
  return step === undefined ? undefined : own[own.indexOf(here) + step];
}

/** The empty hours: a press on one starts a session there. They are one stop for the Tab key; arrows go from one to the next. */
function EmptyHours({
  props: { language, start },
  empty,
  lanes,
  stretches,
}: Readonly<{
  props: DayProps;
  empty: readonly Empty[];
  lanes: readonly Lane[];
  stretches: readonly Stretch[];
}>) {
  const t = useTranslator(language);
  const box = useRef<HTMLDivElement>(null);
  const [stands, setStands] = useState("");
  const keyOf = ({ lane, from }: Empty) => `${lane}:${from}`;
  const stop = empty.find((one) => keyOf(one) === stands) ?? empty[0];
  const move = (here: Empty) => (pressed: KeyboardEvent<HTMLButtonElement>) => {
    const rtl = getComputedStyle(pressed.currentTarget).direction === "rtl";
    const next = neighbour(empty, here, pressed.key, rtl);
    if (next !== undefined) {
      pressed.preventDefault();
      box.current?.querySelector<HTMLElement>(`[data-key="${keyOf(next)}"]`)?.focus();
    }
  };
  if (start === undefined) {
    return null;
  }
  return (
    <div ref={box}>
      {empty.map((one) => {
        const lane = lanes[one.lane];
        const place = lane === undefined ? "" : nameIn(lane, language);
        const top = depthOf(stretches, one.from);
        return (
          <button
            key={keyOf(one)}
            type="button"
            className={styles.empty}
            data-key={keyOf(one)}
            tabIndex={one === stop ? 0 : -1}
            style={at({ at: top, long: depthOf(stretches, one.to, true) - top, lane: one.lane })}
            aria-label={
              place === ""
                ? t("program.agenda.at", { time: clockAt(one.from) })
                : t("program.agenda.atIn", { time: clockAt(one.from), place })
            }
            onFocus={() => setStands(keyOf(one))}
            onKeyDown={move(one)}
            onClick={() => start(one.from, lane)}
          >
            <Icon name="plus" />
            <span dir="ltr">{clockAt(one.from)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The name of each stage or hall over its lane; an agenda without any place needs none. */
function Heads({ language, lanes }: Readonly<{ language: Language; lanes: readonly Lane[] }>) {
  const t = useTranslator(language);
  return lanes.every(({ key }) => key === "") ? null : (
    <div className={styles.heads} aria-hidden="true">
      <span />
      {lanes.map((lane) => (
        <strong key={lane.key} data-nowhere={lane.key === "" ? "" : undefined}>
          <bdi>{lane.key === "" ? t("program.agenda.noPlace") : nameIn(lane, language)}</bdi>
        </strong>
      ))}
    </div>
  );
}

/** Over a long stretch in which nothing happens: a press brings its hours out under this line, another folds them again. */
function Fold({
  language,
  stretch: { from, to, folded },
  top,
  turn,
}: Readonly<{ language: Language; stretch: Stretch; top: number; turn: () => void }>) {
  const t = useTranslator(language);
  return (
    <button
      type="button"
      className={styles.fold}
      style={at({ at: top })}
      aria-expanded={!folded}
      onClick={turn}
    >
      <span>
        {t(folded ? "program.agenda.show" : "program.agenda.hide")} · <Times from={from} to={to} />
      </span>
      <Icon name="chevron" mirror={false} />
    </button>
  );
}

type Moment = ReturnType<typeof momentOf>;

/** So near to a full hour, before and after it and in heights of an hour, the time of this moment covers its name. */
const COVERS = { before: 0.09, after: 0.4 } as const;

const covers = (moment: Moment | null, depth: number): boolean =>
  moment !== null && moment.at - depth > -COVERS.before && moment.at - depth < COVERS.after;

/** The hours down the side. */
const Hours = ({
  stretches,
  moment,
}: Readonly<{ stretches: readonly Stretch[]; moment: Moment | null }>) =>
  drawnHours(stretches).map((hour) => {
    const depth = depthOf(stretches, hour);
    return (
      <span
        key={hour}
        aria-hidden="true"
        className={styles.hour}
        data-covered={covers(moment, depth) ? "" : undefined}
        style={at({ at: depth })}
      >
        <span dir="ltr">{clockAt(hour)}</span>
      </span>
    );
  });

/** The line that moves through the hours while the event is live, behind the sessions; its time among the hours is always whole. */
const Now = ({ now, moment }: Readonly<{ now: number; moment: Moment }>) => (
  <>
    {moment.folded ? null : (
      <span aria-hidden="true" className={styles.now} style={at({ at: moment.at })} />
    )}
    <span aria-hidden="true" className={styles.moment} style={at({ at: moment.at })}>
      <bdi dir="ltr">{clockAt(now)}</bdi>
    </span>
  </>
);

/**
 * One day of the agenda where there is room (OD-35): the hours down the side, a lane for each stage or hall, and every
 * session as long as it lasts. What runs now is marked, and an empty hour is a press away from a session.
 */
export function DayBoard(props: DayProps) {
  const { language, day, clock, sessions, timed } = props;
  const [unfolded, setUnfolded] = useState<readonly number[]>([]);
  const turn = (from: number) => () =>
    setUnfolded((before) =>
      before.includes(from) ? before.filter((one) => one !== from) : [...before, from],
    );
  const lanes = lanesOf(sessions, timed);
  const hours = hoursOf(timed, day, clock);
  const stretches = stretchesOf(hours, timed, unfolded);
  const now =
    props.now === null || props.now < hours.from || props.now > hours.to ? null : props.now;
  const moment = now === null ? null : momentOf(stretches, now);
  const inLanes = lanes.map((_, lane) =>
    timed.filter(({ session }) => laneOf(lanes, session) === lane),
  );
  const open = openOn(day, clock);
  const empty = inLanes.flatMap((own, lane) =>
    emptyPlaces(stretches, own, open).map((free) => ({ ...free, lane })),
  );
  const beside = new Map(inLanes.flatMap((own) => [...columnsOf(own)]));
  const depth = depthOf(stretches, hours.to);
  return (
    <div
      className={styles.board}
      data-many={lanes.length > 4 ? "" : undefined}
      style={at({ lanes: lanes.length, depth })}
    >
      <Heads language={language} lanes={lanes} />
      <div className={styles.day}>
        <Hours stretches={stretches} moment={moment} />
        {stretches
          .filter(({ folds }) => folds)
          .map((stretch) => (
            <Fold
              key={stretch.from}
              language={language}
              stretch={stretch}
              top={depthOf(stretches, stretch.from, true)}
              turn={turn(stretch.from)}
            />
          ))}
        {lanes.slice(1).map((lane, index) => (
          <span
            key={lane.key}
            aria-hidden="true"
            className={styles.divide}
            style={at({ lane: index + 1 })}
          />
        ))}
        <ol className={styles.blocks}>
          {timed.map((one) => (
            <Block
              key={one.session.id}
              props={props}
              one={one}
              stretches={stretches}
              lanes={lanes}
              beside={beside.get(one.session.id)}
            />
          ))}
        </ol>
        <EmptyHours props={props} empty={empty} lanes={lanes} stretches={stretches} />
        {now === null || moment === null ? null : <Now now={now} moment={moment} />}
      </div>
    </div>
  );
}
