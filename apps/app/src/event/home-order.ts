import { isListed, type HomeKey } from "@questify/shared";
import type { Around } from "#src/event/around.ts";
import type { TapOutcome } from "#src/event/home-content.ts";

/** What Home draws in its list: the organizer's blocks and cards, and the photo wall, which the layout has no name for. */
export type HomePart = HomeKey | "photos";

/** The podium shows the same three players as the ranking, so where both are on only the podium stands. */
const withoutTwins = (shown: readonly HomeKey[]): readonly HomeKey[] =>
  shown.includes("podium") ? shown.filter((key) => key !== "ranking") : shown;

/**
 * The list below the town, in the organizer's order. What Home keeps in a place of its own is left out. The photos of the
 * players stand before the sponsors, else before the links, whichever of them the organizer kept.
 */
export function homeParts(shown: readonly HomeKey[], photos: boolean): readonly HomePart[] {
  const list: readonly HomePart[] = withoutTwins(shown).filter(isListed);
  if (!photos) return list;
  const next = [list.indexOf("sponsors"), list.indexOf("links")].find((place) => place >= 0);
  const at = next ?? list.length;
  return [...list.slice(0, at), "photos", ...list.slice(at)];
}

/** A page of the event with something on it. */
export type Door = "agenda" | "maps";

/**
 * The pages worth a door of their own (C-14): something stands on them, and none of the organizer's buttons on this Home
 * leads there already.
 */
export const doorsOf = (
  there: Readonly<Record<Door, boolean>>,
  links: readonly TapOutcome[],
): readonly Door[] =>
  (["agenda", "maps"] as const).filter(
    (door) => there[door] && !links.some((link) => link.kind === door),
  );

/** The pages that are known to hold nothing. One that has not been read yet, or could not be, is not among them. */
export const emptyPages = ({
  sessions,
  maps,
}: Pick<Around, "sessions" | "maps">): readonly Door[] => [
  ...(sessions?.length === 0 ? (["agenda"] as const) : []),
  ...(maps?.maps.length === 0 ? (["maps"] as const) : []),
];
