import { formatNumber, type Language } from "@questify/shared";
import { PAGE } from "#src/event/stage.ts";
import { linesOf } from "#src/event/town-name.ts";
import type { Translate } from "#src/i18n/words.ts";

/** The widest the card of the next step gets. */
export const CARD_WIDEST = 480;
/** The card's own air and edge, on both sides. */
const INSIDE = (16 + 1) * 2;
/** From the end of the card's button to the end of the card. */
export const UNDER_BUTTON = 17;
/** Between the picture and the words beside it. */
export const BESIDE = 14;

/**
 * How the card lies. `beside`: everything stands beside the picture. `under`: only the name does, and the facts lie under
 * both, as wide as the card. `stacked`: the name lies under the picture as well. `bare`: a very long name has taken the
 * picture's place, so the button stays in view.
 */
export type Lie = "beside" | "under" | "stacked" | "bare";

/** The size of the picture. */
export const PICTURE: Readonly<Record<Lie, number>> = {
  beside: 72,
  under: 56,
  stacked: 72,
  bare: 0,
};

/** The letters of a quest's name: large for a usual one, smaller for one that takes many lines. It is never cut. */
const SIZES = [
  { fontSize: 20, lineHeight: 29, lines: 3 },
  { fontSize: 17, lineHeight: 25, lines: 3 },
  { fontSize: 15, lineHeight: 22, lines: Number.POSITIVE_INFINITY },
] as const;
const LEAST = SIZES[2];
/** A name with more lines than this in the smallest letters takes the place of the picture. */
const PICTURED = 4;

/** How wide the name's lines get. */
function lineOf(width: number, lie: Lie): number {
  const picture = lie === "beside" || lie === "under" ? PICTURE[lie] + BESIDE : 0;
  return Math.min(width, CARD_WIDEST) - PAGE * 2 - INSIDE - picture;
}

/** What the card has to fit: the width of the screen, a low one or not (`stageFor`), and the size of the phone's letters. */
export type Fit = Readonly<{ width: number; low: boolean; scale: number }>;

/** The narrower or lower the phone and the larger its letters, the more of the card's width the words get. */
function lieFor({ width, low, scale }: Fit): Lie {
  const room = Math.min(width, CARD_WIDEST) / scale;
  if (room < 250) return "stacked";
  return low || room < 350 ? "under" : "beside";
}

export function lieOf(fit: Fit, title: string): Lie {
  const lie = lieFor(fit);
  const lines = linesOf(title, lineOf(fit.width, lie) / (LEAST.fontSize * fit.scale));
  return lines > PICTURED ? "bare" : lie;
}

export function titleType(fit: Fit, title: string) {
  const lie = lieOf(fit, title);
  const line = lineOf(fit.width, lie);
  const fits = (size: (typeof SIZES)[number]) =>
    linesOf(title, line / (size.fontSize * fit.scale)) <= size.lines;
  const { fontSize, lineHeight } = (lie === "bare" ? undefined : SIZES.find(fits)) ?? LEAST;
  return { fontSize, lineHeight };
}

/** What an evening came to: the place and the points it was counted from, or simply all that was earned. */
export function farewell(
  { place, score, ranked }: Readonly<{ place: number | null; score: number; ranked: boolean }>,
  t: Translate,
  language: Language,
): string {
  const points = formatNumber(score, language);
  if (place !== null) return t("town.final", { rank: formatNumber(place, language), points });
  if (score === 0) return "";
  return t(ranked ? "town.finalPoints" : "town.finalEarned", { points });
}
