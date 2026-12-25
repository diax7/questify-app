import { SPONSOR_TIERS, type SponsorTier, type TeamSponsor } from "@questify/shared";
import { stageKey, standOf } from "#src/lib/quest-trail.ts";

/**
 * The order of the sponsors by hand: every tier and its sponsors by their keys, in one line from the first tier to the
 * last, as a trail has its stages and quests. Inside a tier the server keeps them by the time they were added, so a move
 * counts only when it ends in another tier.
 */

export const tierKeys = (sponsors: readonly TeamSponsor[]): readonly string[] =>
  SPONSOR_TIERS.flatMap((tier) => [
    stageKey(tier),
    ...sponsors.filter((sponsor) => sponsor.tier === tier).map(({ id }) => id),
  ]);

/** The tier a sponsor stands in on this line. */
export const tierIn = (keys: readonly string[], sponsorId: string): SponsorTier | undefined =>
  SPONSOR_TIERS.find((tier) => tier === standOf(keys, sponsorId)?.categoryId);

/** The line with one sponsor as the last of a tier, where the server puts it for now. */
export function intoTier(
  keys: readonly string[],
  sponsorId: string,
  tier: SponsorTier,
): readonly string[] {
  const rest = keys.filter((key) => key !== sponsorId);
  const next = SPONSOR_TIERS[SPONSOR_TIERS.indexOf(tier) + 1];
  const at = next === undefined ? rest.length : rest.indexOf(stageKey(next));
  return [...rest.slice(0, at), sponsorId, ...rest.slice(at)];
}

/** The tier above and the one below, where there is one. */
export const tiersAround = (
  tier: SponsorTier,
): Readonly<{ above: SponsorTier | undefined; below: SponsorTier | undefined }> => {
  const at = SPONSOR_TIERS.indexOf(tier);
  return { above: SPONSOR_TIERS[at - 1], below: SPONSOR_TIERS[at + 1] };
};
