"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import styles from "#src/ui/charts.module.css";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { nameInfo } from "#src/ui/name-info.ts";

/**
 * Analytics figures and charts (T-607, ADR-392). Plain HTML and SVG, no chart library: one data colour from the theme,
 * thin marks, a hairline grid and the value at the end of every bar. A chart never leaves a value to colour alone, and
 * every value its hover shows is also on the page (a label, a row or the "View more" list).
 */

/**
 * A grid of equal cards. `tiles` are the small figure tiles, `panels` the larger cards (two across where the page has the
 * room); the cards of one row are as tall as the tallest.
 */
export function PanelGrid({
  kind = "panels",
  children,
}: Readonly<{ kind?: "tiles" | "panels"; children: ReactNode }>) {
  return <div className={kind === "tiles" ? styles.tiles : styles.panels}>{children}</div>;
}

/**
 * One figure under its name: the name is the tile's heading, `info` an `InfoTip` beside it (ADR-370). The tile is a
 * region named by its heading; where two tiles (or a tile and a part of the page) share a title, `name` gives the region
 * its own, so no two landmarks of a page read alike. `level` is the heading's, `3` under a part's `h2`, `2` straight
 * under the page title.
 */
export function Tile({
  title,
  info,
  name,
  level = 3,
  children,
}: Readonly<{
  title: string;
  info?: ReactNode;
  name?: string;
  level?: 2 | 3;
  children: ReactNode;
}>) {
  const id = useId();
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section
      className={styles.tile}
      {...(name === undefined ? { "aria-labelledby": id } : { "aria-label": name })}
    >
      <div className={styles.tileLabel}>
        <Heading id={id} className={styles.tileTitle}>
          {title}
        </Heading>
        {nameInfo(info, title)}
      </div>
      {children}
    </section>
  );
}

/** The number of a tile. */
export function Figure({ children }: Readonly<{ children: ReactNode }>) {
  return <p className={styles.figure}>{children}</p>;
}

export type BarRow = Readonly<{
  key: string;
  label: ReactNode;
  /** The value at the end of the row, as text. */
  value: ReactNode;
  /** The bar's length from 0 to 1. */
  share: number;
  /** A word beside the label (the largest drop), so a mark is never told by colour alone. */
  flag?: ReactNode;
  /** A line under the bar. */
  meta?: ReactNode;
}>;

/**
 * Horizontal bars from the start edge, 10px thick with a 4px rounded end, each with its value in words and digits.
 * `ordered` is for steps that follow each other.
 */
export function BarRows({
  rows,
  ordered = false,
}: Readonly<{ rows: readonly BarRow[]; ordered?: boolean }>) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag className={styles.bars}>
      {rows.map((row) => {
        const share = Math.max(0, Math.min(1, row.share));
        return (
          <li key={row.key} className={styles.bar}>
            <div className={styles.barHead}>
              <span className={styles.barLabel}>
                {row.label}
                {row.flag}
              </span>
              <span className={styles.barValue}>{row.value}</span>
            </div>
            <div className={styles.track} aria-hidden="true">
              <div
                className={styles.fill}
                style={
                  share === 0
                    ? { inlineSize: 0 }
                    : { inlineSize: `${share * 100}%`, minInlineSize: "4px" }
                }
              />
            </div>
            {row.meta === undefined ? null : <span className={styles.barMeta}>{row.meta}</span>}
          </li>
        );
      })}
    </Tag>
  );
}

export type ChartPoint = Readonly<{
  /** Where the point sits on the time axis. */
  x: number;
  value: number;
  /** The time in full, for the readout. */
  label: string;
  /** The time in short, for the ends of the axis. */
  short: string;
}>;

/** What a line over time says beside itself, while nothing on it is read out. */
export type TimeMarks = Readonly<{
  /** The names under it, each under its own place (`x` as the points have it). */
  names: readonly Readonly<{ x: number; text: string }>[];
  /** Where a new day begins. */
  cuts: readonly number[];
  /** The words over its highest point: its time and its value. */
  peak: string | null;
  /** The last point can still grow, so it is a ring and no dot. */
  open: boolean;
}>;

/** Room at both ends of a line with names, in percent, so the first and the last name stand under their own points. */
const ENDS = 5;

const geometryOf = (points: readonly ChartPoint[], top: number, ends: number) => {
  const first = points[0]?.x ?? 0;
  const span = (points.at(-1)?.x ?? 0) - first;
  const across = (x: number) => (span === 0 ? 50 : ends + ((x - first) / span) * (100 - 2 * ends));
  const xs = points.map((point) => across(point.x));
  const ys = points.map((point) => 100 - (point.value / top) * 100);
  const line = points
    .map((_, index) => `${index === 0 ? "M" : "L"}${xs[index]} ${ys[index]}`)
    .join(" ");
  return { across, xs, ys, line, wash: `${line} L${xs.at(-1) ?? 0} 100 L${xs[0] ?? 0} 100 Z` };
};

/**
 * Which point the readout is on: the nearest to the pointer (moved over, pressed or tapped), or the one the arrow keys,
 * Home and End moved to. `null` while nothing opened it, when the end of the line is shown without a readout. A mouse
 * leaving closes it; a finger lifting does not, so a tap leaves the readout open until focus moves away.
 */
function useReadout(xs: readonly number[]) {
  const [active, setActive] = useState<number | null>(null);
  const last = xs.length - 1;
  const shown = active ?? last;
  const nearest = (event: PointerEvent<HTMLDivElement>): number => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / Math.max(1, box.width)) * 100;
    let best = 0;
    for (const [index, position] of xs.entries()) {
      if (Math.abs(position - at) < Math.abs((xs[best] ?? 0) - at)) {
        best = index;
      }
    }
    return best;
  };
  const handlers = {
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => setActive(nearest(event)),
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => setActive(nearest(event)),
    onPointerLeave: (event: PointerEvent<HTMLDivElement>) => {
      if (event.pointerType === "mouse") {
        setActive(null);
      }
    },
    onFocus: () => setActive((current) => current ?? last),
    onBlur: () => setActive(null),
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      const moves: Readonly<Record<string, number>> = {
        ArrowLeft: Math.max(0, shown - 1),
        ArrowDown: Math.max(0, shown - 1),
        ArrowRight: Math.min(last, shown + 1),
        ArrowUp: Math.min(last, shown + 1),
        Home: 0,
        End: last,
      };
      const next = moves[event.key];
      if (next !== undefined) {
        event.preventDefault();
        setActive(next);
      } else if (event.key === "Escape") {
        setActive(null);
      }
    },
  };
  return { active, shown, handlers };
}

/** The crosshair and the readout beside it, value first, on the side of the crosshair that has room. */
function Readout({
  point,
  x,
  format,
}: Readonly<{ point: ChartPoint; x: number; format: (value: number) => string }>) {
  return (
    <>
      <span className={styles.cross} style={{ insetInlineStart: `${x}%` }} />
      <span
        className={styles.tip}
        style={{
          insetInlineStart: `${x}%`,
          transform: x > 50 ? "translateX(calc(-100% - 8px))" : "translateX(8px)",
        }}
      >
        <span className={styles.tipValue}>{format(point.value)}</span>
        <span className={styles.tipTime} dir="auto">
          {point.label}
        </span>
      </span>
      <span role="status">
        <ScreenReaderOnly>{`${point.label}: ${format(point.value)}`}</ScreenReaderOnly>
      </span>
    </>
  );
}

/** The grid, the wash and the line, drawn on a 100 by 100 plot that stretches to its box. */
function Plot({
  ticks,
  top,
  cuts,
  line,
  wash,
}: Readonly<{
  ticks: readonly number[];
  top: number;
  cuts: readonly number[];
  line: string;
  wash: string;
}>) {
  return (
    <svg
      className={styles.plot}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {ticks.map((tick) => (
        <line
          key={tick}
          className={styles.gridLine}
          x1="0"
          x2="100"
          y1={100 - (tick / top) * 100}
          y2={100 - (tick / top) * 100}
        />
      ))}
      {cuts.map((x) => (
        <line key={x} className={styles.cut} x1={x} x2={x} y1="0" y2="100" />
      ))}
      <path className={styles.wash} d={wash} />
      <path className={styles.line} d={line} />
    </svg>
  );
}

/** Under its own point; the last point's name ends with the plot, so a long one stays inside its card on a phone. */
const nameAt = (x: number) =>
  x < 100 - ENDS ? { insetInlineStart: `${x}%` } : { insetInlineEnd: 0, transform: "none" };

/** The names of the line under their own places; without names its first and its last time, under its ends. */
function TimeAxis({
  points,
  names,
}: Readonly<{ points: readonly ChartPoint[]; names: TimeMarks["names"] | undefined }>) {
  return names === undefined ? (
    <div className={styles.xAxis}>
      <span dir="auto">{points[0]?.short}</span>
      {points.length > 1 ? <span dir="auto">{points.at(-1)?.short}</span> : null}
    </div>
  ) : (
    <div className={styles.names} aria-hidden="true">
      {names.map(({ x, text }) => (
        // An Arabic name turns only itself: its place is counted from the left, as the line runs.
        <span key={x} style={nameAt(x)}>
          <bdi>{text}</bdi>
        </span>
      ))}
    </div>
  );
}

/** Where a dot or its words stand on the plot, in percent. */
type Spot = Readonly<{ x: number; y: number }>;

const spotStyle = ({ x, y }: Spot) => ({ insetInlineStart: `${x}%`, insetBlockStart: `${y}%` });

/** Near an end of the line the words over a point stand to the side that has room. */
const sideOf = (x: number): "start" | "end" | undefined =>
  x < 25 ? "start" : x > 75 ? "end" : undefined;

/** The highest point and the words over it. */
function Peak({ spot, text }: Readonly<{ spot: Spot; text: string }>) {
  return (
    <>
      <span className={styles.dot} style={spotStyle(spot)} />
      <span className={styles.peak} data-side={sideOf(spot.x)} style={spotStyle(spot)}>
        <bdi>{text}</bdi>
      </span>
    </>
  );
}

const NO_MARKS = { names: undefined, cuts: [], peak: null, open: false } as const;

/** What stands on the line: its highest point while nothing is read out, and the point read out, else its end. */
function Points({
  points,
  xs,
  ys,
  active,
  shown,
  peak,
  open,
  format,
}: Readonly<{
  points: readonly ChartPoint[];
  xs: readonly number[];
  ys: readonly number[];
  active: number | null;
  shown: number;
  peak: string | null;
  open: boolean;
  format: (value: number) => string;
}>) {
  const spotOf = (index: number): Spot => ({ x: xs[index] ?? 0, y: ys[index] ?? 0 });
  const point = points[shown];
  const rings = open && shown === points.length - 1;
  return (
    <>
      {active === null && peak !== null ? (
        <Peak spot={spotOf(ys.indexOf(Math.min(...ys)))} text={peak} />
      ) : null}
      <span
        className={styles.dot}
        data-open={rings ? "" : undefined}
        style={spotStyle(spotOf(shown))}
      />
      {active === null || point === undefined ? null : (
        <Readout point={point} x={spotOf(shown).x} format={format} />
      )}
    </>
  );
}

/**
 * A line with a 10% wash under it (a running count), 2px thick, with a dot on the point read out (the end of the line
 * until a pointer or the keyboard moves it). Hovering, pressing or tapping the plot, or focusing it and pressing the
 * arrow keys, Home or End, moves a crosshair to the nearest point and reads it out, value first. A text summary is
 * always on the page for a screen reader. The time runs from left to right in both languages. With `marks` the names of
 * the hours or days stand under their places, its highest point says when that was, and an end that can still grow is a
 * ring.
 */
export function LineChart({
  points,
  ticks,
  name,
  summary,
  marks,
  format,
}: Readonly<{
  points: readonly ChartPoint[];
  /** The axis' values from 0 up; the last is the top of the plot. */
  ticks: readonly number[];
  /** What the chart shows, for a screen reader. */
  name: string;
  /** The chart in words (how many points, the first and the last), read by a screen reader without focusing the plot. */
  summary: string;
  marks?: TimeMarks;
  format: (value: number) => string;
}>) {
  const summaryId = useId();
  const top = ticks.at(-1) ?? 1;
  const { names, cuts, peak, open } = marks ?? NO_MARKS;
  const { across, xs, ys, line, wash } = geometryOf(points, top, names === undefined ? 0 : ENDS);
  const { active, shown, handlers } = useReadout(xs);
  if (points.length === 0) {
    return null;
  }
  return (
    <div className={styles.chart} dir="ltr" data-peak={peak === null ? undefined : ""}>
      <div className={styles.yAxis} aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} className={styles.yTick}>
            {format(tick)}
          </span>
        ))}
      </div>
      <div
        className={styles.area}
        role="group"
        aria-label={name}
        aria-describedby={summaryId}
        tabIndex={0}
        {...handlers}
      >
        <ScreenReaderOnly id={summaryId}>{summary}</ScreenReaderOnly>
        <Plot ticks={ticks} top={top} cuts={cuts.map(across)} line={line} wash={wash} />
        <Points {...{ points, xs, ys, active, shown, peak, open, format }} />
      </div>
      <TimeAxis points={points} names={names?.map((one) => ({ ...one, x: across(one.x) }))} />
    </div>
  );
}
