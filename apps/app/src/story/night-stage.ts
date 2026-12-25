import {
  GATE,
  UNITS,
  framedIn,
  seenFrom,
  type Shot,
  type Size,
  type View,
} from "#src/story/finish-view.ts";
import { CLOSE, type StoryPage } from "#src/story/story-pages.ts";

/** The widest the night gets: in a larger window it stands in the middle, like a picture in its frame, and upright. */
const WIDEST = 560;
const UPRIGHT = 0.75;
/** The dark around that frame, above and below. */
const AROUND = 18;
/** The nearest any camera comes. The painting is drawn as large as it needs then, so nothing on it is ever enlarged. */
export const NEAREST = 1.6;
/** The corners of the painting where all of it is seen, in units. */
const CORNER = 14;

export type NightStage = Readonly<{
  /** What the camera fills: the whole window of a phone. */
  frame: Size & Readonly<{ x: number; y: number; framed: boolean }>;
  /** How large the painting is drawn, and how many points of that are one of its units. */
  box: Size;
  unit: number;
  corner: number;
}>;

function stageOf(frame: NightStage["frame"], nearest: number = NEAREST): NightStage {
  const unit = Math.max(frame.width / UNITS.width, frame.height / UNITS.height) * nearest;
  return {
    frame,
    box: { width: UNITS.width * unit, height: UNITS.height * unit },
    unit,
    corner: CORNER * unit,
  };
}

/** Lays the painted night out for a window. */
export function nightStage(window: Size): NightStage {
  const framed = window.width > WIDEST;
  const y = framed ? AROUND : 0;
  const height = window.height - 2 * y;
  const width = framed ? Math.min(WIDEST, height * UPRIGHT) : window.width;
  return stageOf({ width, height, x: (window.width - width) / 2, y, framed });
}

/** The same for a box that the night fills to its edges, such as a sheet; `nearest` is 1 where no camera moves. */
export const stageIn = ({ width, height }: Size, nearest?: number): NightStage =>
  stageOf({ width, height, x: 0, y: 0, framed: false }, nearest);

/** The painted moon, from side to side and how far down, in units: it is seen whole or not at all. */
const MOON = { from: 317, to: 333, foot: 41 } as const;

/** The whole night with the town at its foot; a little to the side where the edge of the window would cut the moon. */
export function wholeNight({ box, frame }: NightStage): View {
  const half = Math.min(1, frame.width / frame.height / (UNITS.width / UNITS.height)) / 2;
  const right = (0.5 + half) * UNITS.width;
  const aside = right > MOON.from && right < MOON.to ? (MOON.to - right) / UNITS.width : 0;
  return seenFrom(box, frame, { x: 0.5 + aside, y: 1, zoom: 1 });
}

/** The line at the top of a moment, and the foot with its one button. */
export const LINE = 56;
const FOOT = 90;
/** The air between the line and the framed picture. */
const AIR = 10;

/** The lit gate in the middle, and the camera so near that the moon is over the window: it would hang in the line. */
const NIGHT: Shot = {
  x: GATE.x / UNITS.width,
  y: 1,
  zoom: UNITS.height / (UNITS.height - MOON.foot),
};

/** What the phone's own edges take of the window. */
export type Edges = Readonly<{ top: number; bottom: number }>;

export type StoryViews = Readonly<{
  /** Before the story begins, and on every page about the sky. */
  night: View;
  /** On each of its pages. */
  on: readonly View[];
  /** All of the painting, as the picture at the end. */
  framed: View;
}>;

/** Where the camera is. */
export function storyViews(
  stage: NightStage,
  pages: readonly StoryPage[],
  { top, bottom }: Edges,
): StoryViews {
  const { box, frame } = stage;
  const night = seenFrom(box, frame, NIGHT);
  const framed = framedIn(box, frame, { top: top + LINE + AIR, bottom: bottom + FOOT });
  const from = (page: StoryPage): View => {
    if (page === "picture") return framed;
    const shot = CLOSE[page];
    return shot === undefined ? night : seenFrom(box, frame, shot);
  };
  return { night, on: pages.map(from), framed };
}

/** Its top left corner in the window, and its size. */
export type Lies = Size & Readonly<{ x: number; y: number }>;

/** Where the whole painting lies in the window, for a camera that stands in this place. */
export function liesAt({ frame, box }: NightStage, { x, y, scale }: View): Lies {
  const [width, height] = [box.width * scale, box.height * scale];
  return {
    width,
    height,
    x: frame.x + (frame.width - width) / 2 + x,
    y: frame.y + (frame.height - height) / 2 + y,
  };
}

/** How far from the window's top a point of the painting is then. */
export function heightOf(stage: NightStage, view: View, y: number): number {
  const lies = liesAt(stage, view);
  return lies.y + (y / UNITS.height) * lies.height;
}
