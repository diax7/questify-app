import { IDEA_ART, TAB_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { TapOutcome } from "#src/event/home-content.ts";

const PICTURES: Readonly<Record<Exclude<TapOutcome["kind"], "link">, ArtName>> = {
  agenda: IDEA_ART.agenda,
  maps: TAB_ART.map,
  shop: TAB_ART.rewards,
  quest: TAB_ART.quests,
};

/** The picture of the place a button of the organizer leads to; a page on the web has none of ours. */
export const outcomeArt = (outcome: TapOutcome | null): ArtName | null =>
  outcome === null || outcome.kind === "link" ? null : PICTURES[outcome.kind];
