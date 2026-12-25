import { MIN_GROUP_SIZE, formatNumber, type Language } from "@questify/shared";
import { useId, type CSSProperties } from "react";
import styles from "#src/components/report/report.module.css";
import { useTold } from "#src/components/report/use-told.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { bucketLabel } from "#src/lib/analytics.ts";
import { softLine, type Course, type Curve, type DayBar } from "#src/lib/report-curve.ts";

/** A place on the plot, in percent, for the style sheet. */
const spot = (x: number, y = 0) => ({ "--x": `${x}%`, "--y": `${y}%` }) as CSSProperties;

/** Near an edge of the plot, what is written over a point starts or ends there instead of standing over its middle. */
const sideOf = (x: number): "start" | "end" | undefined =>
  x < 12 ? "start" : x > 88 ? "end" : undefined;

/** When something was, as short as the curve allows: an hour alone when all of it is one day. */
const momentOf = (
  at: string,
  { hourly, byDay }: Readonly<{ hourly: boolean; byDay: boolean }>,
  language: Language,
): string =>
  hourly && !byDay ? at.slice(11) : bucketLabel(at, hourly ? "hour" : "day", language, false);

/** The line itself, stretched over the plot; its stroke keeps one width whatever the plot's shape. */
function Line({ curve }: Readonly<{ curve: Curve }>) {
  const fill = useId();
  const line = softLine(curve.spots);
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--pine)" stopOpacity="0.3" />
          <stop offset="1" stopColor="var(--pine)" stopOpacity="0.03" />
        </linearGradient>
      </defs>
      <path d={`${line} L100 100 L0 100 Z`} fill={`url(#${fill})`} />
      <path className={styles.line} d={line} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** The quests finished in each hour, or in each day of a long event, as one curve with the busiest one named. */
function EveningCurve({
  language,
  curve,
  hourly,
}: Readonly<{ language: Language; curve: Curve; hourly: boolean }>) {
  const number = (value: number) => formatNumber(value, language);
  const { ticks, hides, peak, names, days, byDay } = curve;
  const busiest = momentOf(peak.at, { hourly, byDay }, language);
  const top = ticks.at(-1) ?? 1;
  const base = hides ? `0–${number(MIN_GROUP_SIZE - 1)}` : number(0);
  return (
    <div
      className={styles.plot}
      dir="ltr"
      role="img"
      aria-label={`${busiest}: ${number(peak.value)}`}
    >
      {ticks.map((tick) => (
        <span key={tick} className={styles.tick} style={spot(0, 100 - (tick / top) * 100)}>
          <small>{tick === 0 ? base : number(tick)}</small>
        </span>
      ))}
      {days.map((x) => (
        <span key={x} className={styles.day} style={spot(x)} />
      ))}
      <Line curve={curve} />
      <span className={styles.peak} style={spot(peak.x, peak.y)} data-side={sideOf(peak.x)}>
        <span>
          <bdi>{busiest}</bdi>
          <strong>{number(peak.value)}</strong>
        </span>
      </span>
      {names.map(({ x, at }) => (
        <small key={at} className={styles.name} style={spot(x)}>
          <bdi>{momentOf(at, { hourly: !byDay, byDay }, language)}</bdi>
        </small>
      ))}
    </div>
  );
}

/** The quests finished on each day of an event with few of them; a day too small to be told has words and no bar. */
function DayBars({ language, days }: Readonly<{ language: Language; days: readonly DayBar[] }>) {
  const told = useTold(language);
  return (
    <ol className={styles.days} dir="ltr">
      {days.map(({ at, count, height }) => (
        <li key={at}>
          <div>
            <span className={styles.dayCount} data-words={height === null ? "" : undefined}>
              <bdi>{told(count)}</bdi>
            </span>
            {height === null || height === 0 ? null : (
              <span className={styles.dayBar} style={{ "--height": height } as CSSProperties} />
            )}
          </div>
          <small>
            <bdi>{bucketLabel(at, "day", language, false)}</bdi>
          </small>
        </li>
      ))}
    </ol>
  );
}

/**
 * How the event went: as one curve, or day by day where its hours are too small to be told. The time runs from left to
 * right in both languages, as in every chart of the dashboard.
 */
export function EventCourse({
  language,
  course,
}: Readonly<{ language: Language; course: Course }>) {
  const t = useTranslator(language);
  const hourly = course.kind === "curve" && course.hourly;
  return (
    <section className={styles.evening} data-kind={course.kind}>
      <h3>{t(hourly ? "office.hourByHour" : "office.dayByDay")}</h3>
      {course.kind === "curve" ? (
        <EveningCurve language={language} curve={course.curve} hourly={course.hourly} />
      ) : (
        <DayBars language={language} days={course.days} />
      )}
    </section>
  );
}
