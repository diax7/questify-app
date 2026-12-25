import type { ArtName } from "#src/art/registry.ts";

/**
 * The painting of the stage in its own points, and what was measured on it (ADR-844). All that the app draws there, the
 * character, the ring behind it, its crest and its plate, takes its place from here, so it stands right at every size.
 */
const PAINTING = { width: 1080, height: 1350 } as const;
const MIDDLE = PAINTING.width / 2;
/** Where on the plinth a character stands: a little nearer than the middle of its top. */
const FEET = 1017;
/** The two lanterns that hang beside the arch, and how far their light reaches. */
const LAMPS = [
  { x: 140, y: 565, reach: 380 },
  { x: 942, y: 670, reach: 340 },
] as const;
/** Under this line the floor is free for words. */
const FLOOR = 1140;

/** What of it a page shows: the `hall` from the top of the arch to the floor, or `close`, only what stands on the plinth. */
const VIEWS = { hall: { from: 180, to: PAINTING.height }, close: { from: 372, to: 1140 } } as const;
export type StageView = keyof typeof VIEWS;

type Figure = Readonly<{
  /** How tall it stands in the painting, and the shape of its picture, which is cut to its outline. */
  tall: number;
  aspect: number;
}>;

/** A bust is as tall as its ears and horns allow; a thing keeps its own size. One that is drawn again is measured again. */
export const FIGURES: Partial<Record<ArtName, Figure>> = {
  "figure-falcon": { tall: 520, aspect: 558 / 640 },
  "figure-fox": { tall: 540, aspect: 607 / 640 },
  "figure-camel": { tall: 560, aspect: 435 / 640 },
  "figure-owl": { tall: 520, aspect: 493 / 640 },
  "figure-cat": { tall: 505, aspect: 546 / 600 },
  "figure-oryx": { tall: 530, aspect: 632 / 640 },
  "figure-horse": { tall: 560, aspect: 430 / 660 },
  "figure-lantern": { tall: 470, aspect: 393 / 640 },
  "figure-hat": { tall: 290, aspect: 582 / 400 },
  "figure-chest": { tall: 322, aspect: 756 / 420 },
};
const STRANGER: Figure = { tall: 460, aspect: 1 };

/** The ring of a frame stands behind the character like a hoop; its picture has a little air around the ring. */
const RING = { size: 628, foot: 1019 } as const;
/** The crest leans at the end of the plinth, and the plate with the title hangs on its edge. */
const CREST = { x: 772, foot: 1062, size: 138 } as const;
const PLATE = { y: 1088, width: 560, least: 210 } as const;
/** Where the crest of a new level is struck, large, before it goes to its place: in the middle of the curtain. */
const STRUCK = { y: 640, size: 360 } as const;
/** A crest is a little taller than wide. */
const CREST_SHAPE = 0.9;

/** A place on the stage, counted from the top left corner of what is shown, in either language. */
export type Place = Readonly<{ x: number; y: number; width: number; height: number }>;

export type StageRoom = Readonly<{
  /** The size of what is shown. */
  width: number;
  height: number;
  /** Points of the screen for one of the painting. */
  scale: number;
  painting: Place;
  lamps: readonly Place[];
  ring: Place;
  crest: Place;
  plate: Place;
  /** Where a new crest is struck. */
  struck: Place;
  /** The line on the plinth where a character stands. */
  feet: number;
  /** Where the floor begins that is free for words. */
  floor: number;
}>;

/** How high the close view has to be so that the painting still fills this width. */
export const closeHeight = (width: number): number =>
  Math.ceil((width / PAINTING.width) * (VIEWS.close.to - VIEWS.close.from));

/** How high the whole hall is at this width. */
export const hallHeight = (width: number): number =>
  Math.round((width / PAINTING.width) * (VIEWS.hall.to - VIEWS.hall.from));

/** In a wide window: what else has to be seen at the first look, header, words, the way on and the bar, and the least. */
const REST = 270;
const LEAST = 390;

/**
 * How wide the hall is in this window: as wide as a phone, and in a wider window as large as it can be while what comes
 * after it is still in sight.
 */
export function hallWidth(
  window: Readonly<{ width: number; height: number }>,
  widest: number,
): number {
  if (window.width <= widest) return window.width;
  const fits = ((window.height - REST) * PAINTING.width) / (VIEWS.hall.to - VIEWS.hall.from);
  return Math.floor(Math.min(widest, Math.max(LEAST, fits)));
}

/** The middle of a place. */
export const centred = ({ x, y, width, height }: Place) => ({
  x: x + width / 2,
  y: y + height / 2,
});

/**
 * Lays the stage out. The hall is as high as its width asks for. The close view is at least that high too, so nobody's feet
 * are ever cut; where a page has more room (`most`) they stand larger and less of the walls is seen.
 */
export function stageRoom(view: StageView, width: number, most = 0): StageRoom {
  const { from, to } = VIEWS[view];
  const height = view === "hall" ? hallHeight(width) : Math.max(closeHeight(width), most);
  const scale = view === "hall" ? width / PAINTING.width : height / (to - from);
  const edge = (width - PAINTING.width * scale) / 2;
  const place = (x: number, y: number, wide: number, high: number): Place => ({
    x: edge + x * scale,
    y: (y - from) * scale,
    width: wide * scale,
    height: high * scale,
  });
  const around = (x: number, y: number, size: number) =>
    place(x - size / 2, y - size / 2, size, size);
  const crest = (x: number, foot: number, size: number) =>
    place(x - size / 2, foot - size / CREST_SHAPE, size, size / CREST_SHAPE);
  // Its words keep their size, so a small stage gives them more of its width.
  const plate = {
    width: Math.min(width, Math.max(PLATE.least, PLATE.width * scale)),
    height: Math.max(26, 72 * scale),
  };
  return {
    width,
    height,
    scale,
    painting: place(0, 0, PAINTING.width, PAINTING.height),
    lamps: LAMPS.map(({ x, y, reach }) => around(x, y, reach)),
    ring: place(MIDDLE - RING.size / 2, RING.foot - RING.size, RING.size, RING.size),
    crest: crest(CREST.x, CREST.foot, CREST.size),
    plate: {
      ...plate,
      x: (width - plate.width) / 2,
      y: (PLATE.y - from) * scale - plate.height / 2,
    },
    struck: crest(MIDDLE, STRUCK.y + STRUCK.size / CREST_SHAPE / 2, STRUCK.size),
    feet: (FEET - from) * scale,
    floor: (FLOOR - from) * scale,
  };
}

/** The stage over a page's own rows is a good third of the window. */
const DESK = { share: 0.38, least: 200, most: 420 } as const;

/**
 * The near view for a page on which it stays in sight. A low, wide window gets a narrower one, so no character is ever
 * cut; `lap` is how much of it lies under the paper in front.
 */
export function deskRoom(
  window: Readonly<{ width: number; height: number }>,
  widest: number,
  lap: number,
): StageRoom {
  const high = Math.round(Math.min(DESK.most, Math.max(DESK.least, window.height * DESK.share)));
  const { from, to } = VIEWS.close;
  const wide = Math.floor((high * PAINTING.width) / (to - from));
  const room = stageRoom("close", Math.min(widest, window.width, wide), high);
  return { ...room, height: high + lap };
}

/** The same place seen from the other side: what stands where a line ends does so in a language read from the right too. */
export const mirrored = (room: StageRoom, place: Place): Place => ({
  ...place,
  x: room.width - place.x - place.width,
});

/** Where a character stands, and the shadow under it. */
export function figurePlace(
  room: StageRoom,
  art: ArtName | null,
): Readonly<{ figure: Place; shadow: Place }> {
  const { tall, aspect } = (art === null ? undefined : FIGURES[art]) ?? STRANGER;
  const { scale, feet } = room;
  const middle = room.width / 2;
  const wide = tall * aspect * scale;
  const dark = { width: wide * 1.3, height: 118 * scale };
  return {
    figure: {
      x: middle - wide / 2,
      y: feet - tall * scale,
      width: wide,
      height: tall * scale,
    },
    shadow: { x: middle - dark.width / 2, y: feet - dark.height * 0.56, ...dark },
  };
}
