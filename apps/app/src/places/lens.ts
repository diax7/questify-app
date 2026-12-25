/** A map as it is looked at: how much closer than at rest, and where the paper's upper left corner then lies in the window. */
export type Lens = Readonly<{ zoom: number; x: number; y: number }>;
export type Size = Readonly<{ width: number; height: number }>;
export type Point = Readonly<{ x: number; y: number }>;

/** The whole map in its window. */
export const WHOLE: Lens = { zoom: 1, x: 0, y: 0 };
/** Closer than this an organizer's picture is only dots. */
export const CLOSEST = 4;
/** What one press of the button, or two quick taps, bring it closer. */
export const STEP = 1.8;

const between = (value: number, least: number, most: number): number =>
  Math.min(most, Math.max(least, value));

/** The nearest look that is allowed: never wider than the window, never past an edge of the paper. */
export function held({ zoom, x, y }: Lens, { width, height }: Size): Lens {
  const close = between(zoom, 1, CLOSEST);
  // `+ 0` makes the -0 of a map at rest a plain 0.
  return {
    zoom: close,
    x: between(x, width - width * close, 0) + 0,
    y: between(y, height - height * close, 0) + 0,
  };
}

/** Closer or wider around a point of the window, which keeps what lies under it: where two fingers are, or a tap was. */
export function zoomed(lens: Lens, zoom: number, around: Point, size: Size): Lens {
  const close = between(zoom, 1, CLOSEST);
  const grows = close / lens.zoom;
  return held(
    {
      zoom: close,
      x: around.x - (around.x - lens.x) * grows,
      y: around.y - (around.y - lens.y) * grows,
    },
    size,
  );
}

/** A point of the paper in the middle of the window, as far as the paper's edges allow. */
export function centred(point: Point, zoom: number, size: Size): Lens {
  const close = between(zoom, 1, CLOSEST);
  return held(
    { zoom: close, x: size.width / 2 - point.x * close, y: size.height / 2 - point.y * close },
    size,
  );
}

/** Whether a point of the paper can be seen, with some air to the edge of the window. */
export function sees(
  { zoom, x, y }: Lens,
  point: Point,
  { width, height }: Size,
  air = 24,
): boolean {
  const at = { x: point.x * zoom + x, y: point.y * zoom + y };
  return at.x >= air && at.y >= air && at.x <= width - air && at.y <= height - air;
}

/** How far two fingers are apart, and the middle between them. */
export function pinch(one: Point, other: Point): Readonly<{ apart: number; middle: Point }> {
  return {
    apart: Math.max(1, Math.hypot(one.x - other.x, one.y - other.y)),
    middle: { x: (one.x + other.x) / 2, y: (one.y + other.y) / 2 },
  };
}
