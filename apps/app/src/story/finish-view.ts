/** The painted night of the end, `finish-night`, is measured in units: 360 across and 640 down, three pixels each. */
export const UNITS = { width: 360, height: 640 } as const;

export type Size = Readonly<{ width: number; height: number }>;
/** A point of the painting, in units. */
export type Spot = Readonly<{ x: number; y: number }>;

/** What the camera looks at, as shares of the painting, and how near it is: at 1 the painting just fills the window. */
export type Shot = Readonly<{ x: number; y: number; zoom: number }>;

/** Where the painting lies then: how far its middle is from the middle of the window, and how much larger it is than drawn. */
export type View = Readonly<{ x: number; y: number; scale: number }>;

/** The colour of the painting's sky, for the moment before the painting is there. */
export const SKY = "#000A03";

/** The lit gate of the town, where the lanterns rise from. */
export const GATE: Spot = { x: 183, y: 518 };

const held = (value: number, most: number): number => Math.max(-most, Math.min(most, value));

/** The painting, drawn in a `box`, as the window shows it from a shot. No edge of it is ever seen. */
export function seenFrom(box: Size, window: Size, { x, y, zoom }: Shot): View {
  const fills = Math.max(window.width / box.width, window.height / box.height);
  const scale = fills * Math.max(1, zoom);
  const [wide, high] = [box.width * scale, box.height * scale];
  return {
    x: held((0.5 - x) * wide, Math.max(0, wide - window.width) / 2),
    y: held((0.5 - y) * high, Math.max(0, high - window.height) / 2),
    scale,
  };
}

/** Night that stays free on both sides of the framed picture. */
const BESIDE = 24;

/** The whole painting as a picture in the window, as large as the room between `top` and `bottom` allows. */
export function framedIn(
  box: Size,
  window: Size,
  { top, bottom }: Readonly<{ top: number; bottom: number }>,
): View {
  const height = Math.max(1, window.height - top - bottom);
  const scale = Math.min((window.width - 2 * BESIDE) / box.width, height / box.height);
  return { x: 0, y: (top - bottom) / 2, scale };
}
