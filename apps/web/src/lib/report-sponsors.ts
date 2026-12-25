import type { Economy, QuestsAnalytics, SouvenirList, TeamSponsor } from "@questify/shared";
import type { Bilingual } from "#src/lib/quests.ts";
import { takenOf } from "#src/lib/reward-shelf.ts";
import { drawnOf, sideOf, toldAlone, toldOf, type Told } from "#src/lib/told.ts";

/**
 * What the event brought a sponsor (FR-1208, FR-1306): the names of everything it is linked to, and what came of it in all.
 * A count is null where nothing of that kind is linked.
 */
export type Brought = Readonly<{
  names: readonly Bilingual[];
  /** How often its quests were finished, on their own or as part of its categories. */
  completions: Told | null;
  /** How many of its rewards are in somebody's hands. */
  collected: Told | null;
  /** How many players its souvenirs went to. */
  received: Told | null;
}>;

/** Something a sponsor can be linked to, with the counts that make up its own. */
type Linked = Readonly<{ name: Bilingual; parts: readonly string[] }>;

/** The counts of one kind by id: the number itself, and how the paper tells it. */
type Counted = ReadonlyMap<string, Readonly<{ count: number; told: Told }>>;

function countedOf(rows: readonly Readonly<{ id: string; count: number }>[]): Counted {
  const told = toldOf(rows.map(({ count }) => count));
  return new Map(
    rows.map(({ id, count }, index) => [id, { count, told: told[index] ?? "fewer" }] as const),
  );
}

/**
 * A sum of counts that the paper tells one by one. Where one of them is not told, the sum less the others would give it
 * back, so the sum is only told by its side of five as well.
 */
function sumOf(ids: readonly string[], counted: Counted): Told | null {
  const parts = [...new Set(ids)].flatMap((id) => counted.get(id) ?? []);
  if (parts.length === 0) {
    return null;
  }
  const sum = parts.reduce((all, { count }) => all + count, 0);
  const hidden = parts.filter(({ told }) => drawnOf(told) === null).length;
  return hidden === 1 ? sideOf(sum) : toldAlone(sum);
}

const partsOf = (rows: readonly Linked[]): readonly string[] => rows.flatMap(({ parts }) => parts);

type Figures = Readonly<{ quests: QuestsAnalytics; economy: Economy; souvenirs: SouvenirList }>;

/** What each sponsor brought, by the links the organizer made; null for one that is linked to nothing. */
export function broughtBy({ quests, economy, souvenirs }: Figures) {
  const all = quests.categories.flatMap((category) => category.quests);
  const single = (rows: readonly Readonly<{ id: string; name: Bilingual }>[]) =>
    new Map<string, Linked>(rows.map(({ id, name }) => [id, { name, parts: [id] }]));
  const known = {
    category: new Map<string, Linked>(
      quests.categories.map(({ id, name, quests: own }) => [
        id,
        { name, parts: own.map((quest) => quest.id) },
      ]),
    ),
    quest: single(all.map(({ id, title }) => ({ id, name: title }))),
    reward: single(economy.rewards),
    souvenir: single(souvenirs.rules.map(({ id, item }) => ({ id, name: item.name }))),
  };
  const counts = {
    quests: countedOf(all.map(({ id, done }) => ({ id, count: done }))),
    rewards: countedOf(
      economy.rewards.map((sold) => ({ id: sold.id, count: takenOf(sold).collected })),
    ),
    souvenirs: countedOf(souvenirs.rules.map(({ id, granted }) => ({ id, count: granted }))),
  };
  return ({ tags }: Pick<TeamSponsor, "tags">): Brought | null => {
    const linked = (kind: keyof typeof known): readonly Linked[] =>
      tags.flatMap((tag) => (tag.kind === kind ? (known[kind].get(tag.targetId) ?? []) : []));
    const play = [...linked("category"), ...linked("quest")];
    const rewards = linked("reward");
    const kept = linked("souvenir");
    const names = [...play, ...rewards, ...kept].map(({ name }) => name);
    return names.length === 0
      ? null
      : {
          names,
          completions: sumOf(partsOf(play), counts.quests),
          collected: sumOf(partsOf(rewards), counts.rewards),
          received: sumOf(partsOf(kept), counts.souvenirs),
        };
  };
}
