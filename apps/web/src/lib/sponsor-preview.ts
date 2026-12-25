import type { PreviewTeam, TeamSponsor } from "@questify/shared";
import { sponsorBody, tagOf, type SponsorTyped } from "#src/lib/sponsor-form.ts";

/** The sponsor somebody writes, as the live phone beside its form shows it (ruling R29). */

/** What it is called while nobody has named it. */
type Nameless = Readonly<{ ar: string; en: string }>;

const written = (id: string, typed: SponsorTyped, nameless: Nameless): TeamSponsor => {
  const { nameAr = null, nameEn = null, booth = null } = sponsorBody(typed);
  const named = nameAr !== null || nameEn !== null;
  return {
    id,
    nameAr: named ? nameAr : nameless.ar,
    nameEn: named ? nameEn : nameless.en,
    tier: typed.tier,
    booth,
    logo: typed.logo,
    banner: typed.banner,
    tags: typed.presents.map(tagOf),
  };
};

/** The event with this one sponsor as it is typed; what it takes over leaves the sponsor that has it now. */
export function withSponsor(
  team: PreviewTeam,
  id: string,
  typed: SponsorTyped,
  nameless: Nameless,
): PreviewTeam {
  const taken = new Set<string>(typed.presents);
  const others = team.sponsors
    .filter((sponsor) => sponsor.id !== id)
    .map((sponsor) => ({
      ...sponsor,
      tags: sponsor.tags.filter(({ kind, targetId }) => !taken.has(`${kind}:${targetId}`)),
    }));
  return {
    ...team,
    sponsors: [written(id, typed, nameless), ...others],
  };
}
