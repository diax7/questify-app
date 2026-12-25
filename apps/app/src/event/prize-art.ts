import type { PublicPrize } from "@questify/shared";
import { rankArt, rewardArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { Bilingual } from "#src/i18n/text.ts";

/** The picture we have for something to win or to save for, by its name in either language. */
export const prizeArt = (name: Bilingual, kind = "item"): ArtName =>
  rewardArt({ name: { ar: name.ar ?? "", en: name.en ?? "" }, kind });

/**
 * The picture of a prize of the ranking: the medal of its first place while every place that wins it has a medal, else the
 * thing itself. So two prizes of one list differ in their pictures as they do in their names.
 */
export const placeArt = ({
  rankFrom,
  rankTo,
  name,
  kind,
}: Pick<PublicPrize, "rankFrom" | "rankTo" | "name" | "kind">): ArtName =>
  (rankArt(rankTo) === null ? null : rankArt(rankFrom)) ?? prizeArt(name, kind);
