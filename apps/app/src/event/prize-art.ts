import type { PublicPrize } from "@questify/shared";
import { rankArt, rewardArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { Bilingual } from "#src/i18n/text.ts";

/** The picture we have for something to win or to save for, by its name in either language. */
export const prizeArt = (name: Bilingual, kind = "item"): ArtName =>
  rewardArt({ name: { ar: name.ar ?? "", en: name.en ?? "" }, kind });

/**
 * The picture of a prize of the ranking: the medal of the one place that wins it. A prize for several places, or for one
 * without a medal, is the thing itself, as on the event's page.
 */
export const placeArt = ({
  rankFrom,
  rankTo,
  name,
  kind,
}: Pick<PublicPrize, "rankFrom" | "rankTo" | "name" | "kind">): ArtName =>
  (rankFrom === rankTo ? rankArt(rankFrom) : null) ?? prizeArt(name, kind);
