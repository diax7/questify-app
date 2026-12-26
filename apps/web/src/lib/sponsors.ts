import {
  SPONSOR_TAG_KINDS,
  type Language,
  type MessageKey,
  type SponsorTagKind,
  type TeamSponsor,
} from "@questify/shared";

/** An event item a sponsor can be tagged to, named in the page's language. */
export type ItemChoice = Readonly<{ id: string; label: string }>;
export type TagChoices = Readonly<Record<SponsorTagKind, readonly ItemChoice[]>>;

const ISSUE_KEYS: Readonly<Record<string, MessageKey>> = {
  name: "sponsors.issue.name",
  nameAr: "sponsors.issue.nameAr",
  nameEn: "sponsors.issue.nameEn",
  tier: "sponsors.issue.tier",
  booth: "sponsors.issue.booth",
  kind: "sponsors.issue.kind",
};

/** The message for a field the API or the database named; an unknown one reads as the general refusal. */
export const sponsorIssueKey = (issue: string): MessageKey =>
  ISSUE_KEYS[issue] ?? "sponsors.issue.sponsor";

/** A sponsor's name in the page's language, the other language's when it has only that one. */
export function sponsorName(sponsor: TeamSponsor, language: Language): string {
  const [first, second] =
    language === "ar" ? [sponsor.nameAr, sponsor.nameEn] : [sponsor.nameEn, sponsor.nameAr];
  return first ?? second ?? "";
}

type Text = { ar?: string | null; en?: string | null } | undefined;

const labelIn = (text: Text, language: Language): string => {
  const other = language === "ar" ? "en" : "ar";
  return text?.[language] ?? text?.[other] ?? "";
};

/** The quests and the categories of the builder's `GET …/quests`, in the page's language. */
export function questChoices(
  body: unknown,
  language: Language,
): Pick<TagChoices, "quest" | "category"> {
  const categories =
    (
      body as
        | { categories?: { id: string; name?: Text; quests?: { id: string; title?: Text }[] }[] }
        | undefined
    )?.categories ?? [];
  return {
    category: categories.map((category) => ({
      id: category.id,
      label: labelIn(category.name, language),
    })),
    quest: categories.flatMap((category) =>
      (category.quests ?? []).map((quest) => ({
        id: quest.id,
        label: labelIn(quest.title, language),
      })),
    ),
  };
}

/** The rewards of `GET …/rewards`, in the page's language. */
export function rewardChoices(body: unknown, language: Language): readonly ItemChoice[] {
  const rewards = (body as { rewards?: { id: string; name?: Text }[] } | undefined)?.rewards ?? [];
  return rewards.map((reward) => ({ id: reward.id, label: labelIn(reward.name, language) }));
}

/** The souvenirs of `GET …/souvenirs`, named in the page's language (T-507c). */
export function souvenirChoices(body: unknown, language: Language): readonly ItemChoice[] {
  const rules =
    (body as { rules?: { id: string; item?: { name?: Text } }[] } | undefined)?.rules ?? [];
  return rules.map((rule) => ({ id: rule.id, label: labelIn(rule.item?.name, language) }));
}

/** The sponsor an item is tagged to, if any. */
export function sponsorOf(
  sponsors: readonly TeamSponsor[],
  kind: SponsorTagKind,
  targetId: string,
): TeamSponsor | undefined {
  return sponsors.find((sponsor) =>
    sponsor.tags.some((tag) => tag.kind === kind && tag.targetId === targetId),
  );
}

/** How many names the delete confirmation lists before it says "and N more". */
export const LISTED_NAMES = 6;

/** Something of the event a sponsor presents. */
export type Presented = ItemChoice & Readonly<{ kind: SponsorTagKind }>;

/**
 * What a sponsor presents, in the order quests, categories, rewards, souvenirs; an item no longer listed is left out.
 */
export const presentedBy = (sponsor: TeamSponsor, choices: TagChoices): readonly Presented[] =>
  SPONSOR_TAG_KINDS.flatMap((kind) =>
    sponsor.tags
      .filter((tag) => tag.kind === kind)
      .flatMap((tag) => {
        const item = choices[kind].find((choice) => choice.id === tag.targetId);
        return item === undefined ? [] : [{ ...item, kind }];
      }),
  );

/** The names of what a sponsor presents, in the same order. */
export const taggedLabels = (sponsor: TeamSponsor, choices: TagChoices): string[] =>
  presentedBy(sponsor, choices).map(({ label }) => label);

/** How many souvenirs a sponsor presents that have no name here: the list of them was not shown to who looks. */
export const unnamedSouvenirs = (sponsor: TeamSponsor, listed: boolean): number =>
  listed ? 0 : sponsor.tags.filter(({ kind }) => kind === "souvenir").length;
