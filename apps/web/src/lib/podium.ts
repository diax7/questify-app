import type { Language, PublicPrize } from "@questify/shared";
import { rewardArt } from "#src/lib/art-meaning.ts";
import type { WebArtName } from "#src/lib/art-names.ts";
import { otherLanguage } from "#src/lib/language.ts";

type Names = Readonly<{ ar: string; en: string }>;

/** What an organizer called something, in the page's language, else in the other one. */
export const nameIn = (name: Names, language: Language): string =>
  name[language] === "" ? name[otherLanguage(language)] : name[language];

const MEDALS: Readonly<Record<number, WebArtName>> = {
  1: "medal-gold",
  2: "medal-silver",
  3: "medal-bronze",
};

/**
 * A prize's picture: the medal of the one place that wins it. A prize for several places, or for one without a medal, is
 * the thing itself, else a wrapped gift. The cup is the ranking, not a prize.
 */
export const prizeArt = ({
  rankFrom,
  rankTo,
  name,
  kind,
}: Readonly<{
  rankFrom: number;
  rankTo: number;
  name: Readonly<{ ar: string | null; en: string | null }>;
  kind: string;
}>): WebArtName =>
  (rankFrom === rankTo ? MEDALS[rankFrom] : undefined) ?? rewardArt({ name, kind, section: null });

/** How many prizes stand on the podium. The others are a list under it. */
export const PODIUM = 3;
/** The longest name, and the longest word in it, that three cards side by side have room for on a phone. */
const SHORT = { name: 24, word: 12 } as const;

/**
 * Whether the first prizes can stand side by side, on a phone too. An organizer writes any name, and one that is too long
 * would break into a word a line there: then the prizes stand under each other.
 */
export const isShortPodium = (prizes: readonly PublicPrize[], language: Language): boolean =>
  prizes.slice(0, PODIUM).every(({ name }) => {
    const written = nameIn(name, language);
    return (
      written.length <= SHORT.name &&
      written.split(/\s+/u).every((word) => word.length <= SHORT.word)
    );
  });
