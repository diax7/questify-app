import { heightOf, stageFor, type Stage } from "#src/event/stage.ts";
import { ROAD } from "#src/event/town-light.ts";

/** The widest the town gets here: in a larger window it stands in the middle, like a picture in its frame. */
const WIDEST = 560;
/** The sky above the town, under the phone's status bar: the same as on the event's own first page. */
const SKY = 20;
/** The picture for phones ends in paper. Here the buttons stand on the road, so that end lies below the window. */
const PAPER_END = 230;

/** A window lower than this gets smaller titles and buttons. */
export const LOW = 700;
/** The largest the letters of a title get, as a share of their own size; the night behind it is made for that. */
export const LARGEST = 1.4;

/** The size of the lantern the app starts with, as the splash screen draws it (`imageWidth` in app.json). */
export const FIRST_LANTERN = 180;
/** How large that lantern is when it hangs on a post of the road, as a share of its first size. */
const HUNG = 0.2;

const MIDDLE = { x: 0.5, y: 0.5 };

const within = (least: number, value: number, most: number) =>
  Math.round(Math.max(least, Math.min(most, value)));

export type StoryStage = Readonly<{
  /** The frame the town fills: the whole window of a phone. */
  frame: Readonly<{ width: number; height: number; framed: boolean }>;
  town: Stage;
  /** The gate in the town, which comes a little nearer with every card, from the frame's top left. */
  gate: Readonly<{ x: number; y: number }>;
  /** The way of the first lantern from the middle of the window to the first post of the road. */
  hop: Readonly<{ x: number; y: number; scale: number }>;
  /** Where a card's title starts, from the window's top: right under the steps of the gate. */
  words: number;
  /** The room it has: two lines. */
  lines: number;
  /** The height of the picture a card shows; it is at most as wide as `reach`. */
  scene: number;
  reach: number;
  /** How far over the middle of that picture the lantern in the gate hangs. */
  far: number;
}>;

/** Lays the first minute out for a window. `safeTop` is what the phone's status bar takes. */
export function storyStage(
  window: Readonly<{ width: number; height: number }>,
  safeTop: number,
): StoryStage {
  const framed = window.width > WIDEST;
  const width = Math.min(window.width, WIDEST);
  const top = safeTop + SKY;
  // As wide as the frame, or wider where the window is so high that the road would end before it.
  const picture = Math.max(width, Math.ceil(((window.height - top) * 9) / 16));
  const height = heightOf("tall", picture);
  const left = (width - picture) / 2;
  const [post, light] = [ROAD.at(0) ?? MIDDLE, ROAD.at(-1) ?? MIDDLE];
  const words = Math.round(top + height * 0.236);
  const lines = window.height < LOW ? 72 : 82;
  const scene = within(168, window.height * 0.31, 268);
  return {
    frame: { width, height: window.height, framed },
    town: {
      ...stageFor(window, safeTop),
      shape: "tall",
      width: picture,
      top,
      height: window.height + PAPER_END,
    },
    gate: { x: width / 2, y: top + height * 0.2 },
    hop: {
      x: Math.round(left + post.x * picture - width / 2),
      y: Math.round(top + post.y * height - window.height / 2),
      scale: HUNG,
    },
    words,
    lines,
    scene,
    reach: Math.min(width - 48, 400),
    far: Math.round(words + lines + scene / 2 - (top + light.y * height)),
  };
}
