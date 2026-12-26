import { formatNumber, type Celebration, type Language } from "@questify/shared";
import { rankArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { Translate } from "#src/i18n/words.ts";
import type { Middle } from "#src/story/scene.ts";

/** Paper falls for the first three; in a festive event for everybody, and in a calm one for nobody. */
export const throwsPaper = (style: Celebration, place: number | null): boolean =>
  style === "festive" || (style === "classic" && place !== null && place <= 3);

/** The form of "14 lanterns" for two and more: Arabic names two without a digit, and counts the rest in three ways. */
function formOf(count: number, language: Language): "two" | "few" | "many" | "hundredMany" {
  if (count === 2) return "two";
  if (language === "en") return "many";
  const lastTwo = count % 100;
  if (lastTwo < 3) return "hundredMany";
  return lastTwo <= 10 ? "few" : "many";
}

/** "14 lanterns lit", «أشعلت 14 فانوسًا»: how many quests the player did, as the lanterns of the trail. */
export const litSaid = (count: number, language: Language, t: Translate): string =>
  t(count === 1 ? "town.litCount.one" : `town.litCount.${formOf(count, language)}`, {
    count: formatNumber(count, language),
  });

/** The lanterns of everybody in the event (FR-407); null while nobody knows them, and for less than two. */
export const togetherSaid = (
  count: number | null,
  language: Language,
  t: Translate,
): string | null =>
  count === null || count < 2
    ? null
    : t(`town.together.${formOf(count, language)}`, { count: formatNumber(count, language) });

/** What an evening came to: what hangs in the sky, and the one heading that says it. */
export type Came<What extends Middle = Middle> = Readonly<{
  middle: What;
  /** The medal of the first three, or another picture. */
  art: ArtName | null;
  /** The place of anybody after them. */
  number: string | null;
  heading: string;
  /** The heading as a screen reader says it. */
  said: string;
}>;
export type WinnersView = Came<"medal" | "number" | "lantern" | "nothing">;

const PLACES = ["town.won", "town.second", "town.third"] as const;

/**
 * What the end of an event says to one player, about nobody but themselves: their medal, their place, or how many lanterns
 * they lit. Somebody who came by without a quest is thanked.
 */
export function winnersView(
  place: number | null,
  lit: number,
  language: Language,
  t: Translate,
): WinnersView {
  if (place !== null) {
    const honour = PLACES[place - 1];
    const number = formatNumber(place, language);
    if (honour === undefined) {
      const heading = t("town.finalRank");
      return { middle: "number", art: null, number, heading, said: `${heading}: ${number}` };
    }
    const heading = t(honour);
    return { middle: "medal", art: rankArt(place), number: null, heading, said: heading };
  }
  const heading = lit > 0 ? litSaid(lit, language, t) : t("recap.thanks");
  const middle = lit > 0 ? "lantern" : "nothing";
  return { middle, art: null, number: null, heading, said: heading };
}
