import { z } from "zod";

/**
 * A sponsor's totals (T-608, FR-1306, FR-1626, ADR-393): visits, completions and redemptions of the items tagged to one
 * sponsor, counts only. A sponsor sees no player, so a count of one to four players is not shown (the floor), the same
 * rule in the dashboard's sponsor view and in the sponsor's spreadsheet.
 */

/** A count of players below this, other than none, is left out of anything made for a sponsor. */
export const MIN_GROUP_SIZE = 5;

const count = z.number().int().min(0);
const text = z.strictObject({ ar: z.string().nullable(), en: z.string().nullable() });
const named = { id: z.uuid(), name: text } as const;

/** What the database door answers: exact counts, which never leave the API. */
export const sponsorRawSchema = z.strictObject({
  sponsor: z.strictObject(named),
  visits: count,
  completions: count,
  redemptions: count,
  quests: z.array(z.strictObject({ id: z.uuid(), title: text, players: count })),
  categories: z.array(z.strictObject({ ...named, players: count })),
  rewards: z.array(z.strictObject({ ...named, redeemed: count })),
  /** The sponsor's active or stopped souvenirs and how many players earned each (T-507c). */
  souvenirs: z.array(z.strictObject({ ...named, earned: count })),
});
export type SponsorRaw = z.infer<typeof sponsorRawSchema>;

/** A count that may be left out: null stands for "fewer than {@link MIN_GROUP_SIZE}". */
const shown = count.nullable();

/** The same for one of the counts that add up to a total, where "more" stands for "{@link MIN_GROUP_SIZE} or more". */
export const groupPartSchema = z.union([count, z.literal("more")]).nullable();
export type GroupPart = z.infer<typeof groupPartSchema>;

/** `GET …/events/{id}/analytics/sponsors/{sponsorId}`: the totals as the sponsor may see them. */
export const sponsorTotalsSchema = z.strictObject({
  sponsor: z.strictObject(named),
  visits: shown,
  completions: shown,
  redemptions: shown,
  quests: z.array(z.strictObject({ id: z.uuid(), title: text, players: groupPartSchema })),
  categories: z.array(z.strictObject({ ...named, players: groupPartSchema })),
  rewards: z.array(z.strictObject({ ...named, redeemed: groupPartSchema })),
  souvenirs: z.array(z.strictObject({ ...named, earned: shown })),
});
export type SponsorTotals = z.infer<typeof sponsorTotalsSchema>;

/** A count as a sponsor may see it: none stays none, one to four is left out. */
export function groupCount(value: number): number | null {
  return value > 0 && value < MIN_GROUP_SIZE ? null : value;
}

/**
 * Whether what is left of the total says each of the counts that are left out: a single one, each as small as its word
 * allows, or each as large.
 */
function givenBack(out: readonly number[]): boolean {
  const sum = out.reduce((all, value) => all + value, 0);
  const few = out.filter((value) => value < MIN_GROUP_SIZE).length;
  const more = out.length - few;
  if (more > 0) return sum === few + more * MIN_GROUP_SIZE;
  return few === 1 || sum === few || sum === few * (MIN_GROUP_SIZE - 1);
}

/**
 * Counts that add up to a total shown beside them. While the total less the rest would give back what is left out, the
 * smallest count still shown is left out with it and only said to be "more".
 */
export function groupParts(values: readonly number[]): GroupPart[] {
  const rising = values.filter((value) => value > 0).sort((a, b) => a - b);
  let out = rising.filter((value) => value < MIN_GROUP_SIZE).length;
  while (out > 0 && out < rising.length && givenBack(rising.slice(0, out))) out += 1;
  const largest = rising[out - 1] ?? 0;
  return values.map((value) => {
    const told = groupCount(value);
    return told === null || told === 0 || told > largest ? told : "more";
  });
}

/**
 * The totals with every count a sponsor may not see left out. The quests' numbers add up to the completions, as the
 * rewards' do to the redemptions. A category may hold a single quest and then says its number again, so it says no more
 * than the quest does.
 */
export function sponsorTotals(raw: SponsorRaw): SponsorTotals {
  const players = groupParts(raw.quests.map((quest) => quest.players));
  const beside = raw.quests.filter((_, at) => players[at] === "more").map((quest) => quest.players);
  const redeemed = groupParts(raw.rewards.map((reward) => reward.redeemed));
  return {
    sponsor: raw.sponsor,
    visits: groupCount(raw.visits),
    completions: groupCount(raw.completions),
    redemptions: groupCount(raw.redemptions),
    quests: raw.quests.map((quest, index) => ({ ...quest, players: players[index] ?? null })),
    categories: raw.categories.map((category) => ({
      ...category,
      players: beside.includes(category.players) ? "more" : groupCount(category.players),
    })),
    rewards: raw.rewards.map((reward, index) => ({ ...reward, redeemed: redeemed[index] ?? null })),
    souvenirs: raw.souvenirs.map((souvenir) => ({
      ...souvenir,
      earned: groupCount(souvenir.earned),
    })),
  };
}
