/** Where a message was said: every place that was open then, the page first and each dialog over it after it. */
type Said = Readonly<{ bad: boolean; places: readonly string[] }>;

/**
 * The place that draws a message, of those that are open now: the one on top. What went wrong stays until it is closed,
 * so it keeps to the place it was said in, or to the one under it once that has closed: over a question that is opened
 * later it would lie on its buttons.
 */
export const placeOf = (open: readonly string[], { bad, places }: Said): string | undefined =>
  (bad ? open.findLast((place) => places.includes(place)) : undefined) ?? open.at(-1);
