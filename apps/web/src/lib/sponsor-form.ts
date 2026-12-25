import type { SponsorBody, SponsorTagKind, SponsorTier, TeamSponsor } from "@questify/shared";
import type { Problems } from "#src/lib/form-problems.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { sponsorIssueKey, sponsorOf } from "#src/lib/sponsors.ts";

/** The form of one sponsor: its own fields, and what of the event it presents. */

/** One item of the event a sponsor can present, as one word: its kind and its id. */
export type Given = `${SponsorTagKind}:${string}`;

export const givenOf = (kind: SponsorTagKind, targetId: string): Given => `${kind}:${targetId}`;

/** The item's kind and id again, as the server names them. */
export function tagOf(given: Given): Readonly<{ kind: SponsorTagKind; targetId: string }> {
  const at = given.indexOf(":");
  return { kind: given.slice(0, at) as SponsorTagKind, targetId: given.slice(at + 1) };
}

/** A sponsor as it is typed. */
export type SponsorTyped = Readonly<{
  nameAr: string;
  nameEn: string;
  tier: SponsorTier;
  booth: string;
  logo: string | null;
  banner: string | null;
  presents: readonly Given[];
}>;

export const newSponsor = (tier: SponsorTier): SponsorTyped => ({
  nameAr: "",
  nameEn: "",
  tier,
  booth: "",
  logo: null,
  banner: null,
  presents: [],
});

export const sponsorTyped = (sponsor: TeamSponsor): SponsorTyped => ({
  nameAr: sponsor.nameAr ?? "",
  nameEn: sponsor.nameEn ?? "",
  tier: sponsor.tier,
  booth: sponsor.booth ?? "",
  logo: sponsor.logo ?? null,
  banner: sponsor.banner ?? null,
  presents: sponsor.tags.map(({ kind, targetId }) => givenOf(kind, targetId)),
});

const textOrNull = (text: string): string | null => (text.trim() === "" ? null : text.trim());

/** What is saved of the sponsor itself. */
export const sponsorBody = (typed: SponsorTyped): SponsorBody => ({
  nameAr: textOrNull(typed.nameAr),
  nameEn: textOrNull(typed.nameEn),
  tier: typed.tier,
  booth: textOrNull(typed.booth),
  logo: typed.logo,
  banner: typed.banner,
});

/** The same sponsor in another tier; its pictures are not named, so they stay as they are. */
export const movedBody = (sponsor: TeamSponsor, tier: SponsorTier): SponsorBody => ({
  nameAr: sponsor.nameAr,
  nameEn: sponsor.nameEn,
  tier,
  booth: sponsor.booth,
});

/** Whether what is saved of the sponsor itself is the same. */
export const sameSponsor = (one: SponsorTyped, other: SponsorTyped): boolean =>
  JSON.stringify(sponsorBody(one)) === JSON.stringify(sponsorBody(other));

/** The form with what is chosen in the list of items, also before "Add" is pressed: a choice is never dropped. */
export const withPicked = (typed: SponsorTyped, picked: Given | null): SponsorTyped =>
  picked === null || typed.presents.includes(picked)
    ? typed
    : { ...typed, presents: [...typed.presents, picked] };

/** The call that gives an item to a sponsor, or to none, and the item it is about. */
const handOver = (given: Given, holder: string | null) => ({
  given,
  call: {
    method: "PUT",
    path: "/sponsor-tags",
    payload: { ...tagOf(given), sponsorId: holder },
  } as const,
});

/** One call for each item that is given or taken away: what goes first makes room for what comes. */
export const tagCalls = (before: SponsorTyped, after: SponsorTyped, sponsorId: string) => [
  ...before.presents
    .filter((one) => !after.presents.includes(one))
    .map((one) => handOver(one, null)),
  ...after.presents
    .filter((one) => !before.presents.includes(one))
    .map((one) => handOver(one, sponsorId)),
];

/** The sponsor an item is with now, when that is not the one in the form. */
export function heldElsewhere(
  sponsors: readonly TeamSponsor[],
  given: Given,
  ownId: string | null,
): TeamSponsor | undefined {
  const { kind, targetId } = tagOf(given);
  const holder = sponsorOf(sponsors, kind, targetId);
  return holder?.id === ownId ? undefined : holder;
}

export type SponsorField = "name" | "tier" | "booth" | "logo" | "banner";

export const nameMissing = ({ nameAr, nameEn }: SponsorTyped): boolean =>
  nameAr.trim() === "" && nameEn.trim() === "";

/** What the form finds by itself: a name in one language is enough. */
export const sponsorProblems = (typed: SponsorTyped): Problems<SponsorField> =>
  nameMissing(typed) ? { name: { says: "sponsors.issue.name" } } : {};

const FIELDS: Readonly<Record<string, SponsorField>> = {
  name: "name",
  nameAr: "name",
  nameEn: "name",
  tier: "tier",
  booth: "booth",
};

/** What the server refused, under the field it is about; undefined for what is about no field. */
export function refusedSponsor(body: unknown): Problems<SponsorField> | undefined {
  const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
  switch (errorCodeOf(body)) {
    case "invalid_sponsor": {
      const issue = String(details["issue"]);
      const field = FIELDS[issue];
      return field === undefined ? undefined : { [field]: { says: sponsorIssueKey(issue) } };
    }
    case "image_unknown":
      return {
        [details["field"] === "banner" ? "banner" : "logo"]: { says: "design.pictureMissing" },
      };
    default:
      return undefined;
  }
}

/** The new sponsor's id in the answer that made it. */
export const madeSponsorId = (body: unknown): string | null => {
  const id = isRecord(body) ? body["id"] : undefined;
  return typeof id === "string" ? id : null;
};
