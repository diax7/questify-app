/** Where the page stands in the window, all in points from its top edge. */
type Page = Readonly<{
  /** The upper edge of what scrolls, and how high that is. */
  edge: number;
  room: number;
  /** Where its content begins: above the edge once it has been scrolled. */
  start: number;
  /** How much of it a line that floats over the page covers. */
  covered: number;
}>;

/** The air a part gets: over it at the top of the page, under it above the footer. */
const OVER = 20;
const UNDER = 12;

/**
 * How far a page has to be scrolled to bring a part into view, or null when it may stay as it is. With `top` the part
 * stands at its upper edge; with `whole` the page goes no further than it takes to see all of the part.
 */
export function scrollTo(
  part: Readonly<{ y: number; height: number }>,
  { edge, room, start, covered }: Page,
  how: "top" | "whole",
): number | null {
  const atTop = Math.max(0, part.y - start - covered - OVER);
  if (how === "top" || part.y < edge + covered) return atTop;
  const hidden = part.y + part.height + UNDER - (edge + room);
  return hidden > 0 ? Math.min(atTop, edge - start + hidden) : null;
}
