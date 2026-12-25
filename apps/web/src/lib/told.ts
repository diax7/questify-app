import { MIN_GROUP_SIZE, groupParts } from "@questify/shared";

/** A count as the paper tells it: the number itself, or only on which side of five it is (ADR-393 (4), ADR-887 (4)). */
export type Told = number | "fewer" | "more";

/** On which side of five a count is that is not told. */
export const sideOf = (count: number): "fewer" | "more" =>
  count < MIN_GROUP_SIZE ? "fewer" : "more";

/**
 * Counts that stand beside their total. One to four people are never told. Where only one count is that small, the total
 * less the others would give it away, so the smallest of the others is told as "five or more" with it.
 */
export const toldOf = (counts: readonly number[]): readonly Told[] =>
  groupParts(counts).map((shown, at) => shown ?? sideOf(counts[at] ?? 0));

/** A count that stands alone, or a total. */
export const toldAlone = (count: number): Told => toldOf([count])[0] ?? count;

/** Only a number that is told may be drawn: a bar or a height beside "Fewer than 5" would say it again. */
export const drawnOf = (count: Told): number | null => (typeof count === "number" ? count : null);
