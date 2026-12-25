import { plainText, wordsTyped } from "#src/lib/find-text.ts";
import type { IconName } from "#src/ui/Icon.tsx";

/** Somewhere a menu's search can take the person: a page, a tab of one, another event, an organizer. */
export type MenuPlace = Readonly<{
  key: string;
  href: string;
  label: string;
  icon: IconName;
  /** What it stands in, said beside it: a tab's link in the menu. */
  within?: string | undefined;
  /** More words it is found by, in both languages, each from its first letter on. Never shown. */
  also?: string | undefined;
}>;

/** A search answers with a list to press, not with everything. */
const MOST = 12;

/** A name may be found in its middle («مهام» in «المهام»); another word only from its start, or «شعار» would find «إشعار». */
const holds = (word: string, { label, within, also }: MenuPlace): boolean =>
  plainText(`${label} ${within ?? ""}`).includes(word) ||
  plainText(also ?? "")
    .split(" ")
    .some((other) => other.startsWith(word));

/**
 * The places a search finds, the likeliest first: names that start with what was typed, then names that hold it, then
 * those found by another word. Within each, the menu's own order stays.
 */
export function placesFor(query: string, places: readonly MenuPlace[]): readonly MenuPlace[] {
  const typed = plainText(query);
  if (typed === "") {
    return [];
  }
  const distance = ({ label }: MenuPlace): number => {
    const at = plainText(label).indexOf(typed);
    return at === 0 ? 0 : at > 0 ? 1 : 2;
  };
  const words = wordsTyped(query);
  return places
    .filter((place) => words.every((word) => holds(word, place)))
    .toSorted((one, other) => distance(one) - distance(other))
    .slice(0, MOST);
}
