import type { QuestifyMetric } from "@questify/shared";
import type { Href } from "expo-router";
import { TAB_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";

type Kind = Readonly<{
  art: ArtName;
  /** Where a player goes to do it. */
  to: Href;
}>;

/** What a Questify quest counts: its picture, the one the console shows for the same kind, and where it is done. */
const KINDS: Readonly<Record<QuestifyMetric, Kind>> = {
  events: { art: TAB_ART.event, to: "/explore" },
  cities: { art: TAB_ART.map, to: "/explore" },
  quests: { art: TAB_ART.quests, to: "/home" },
  interests_set: { art: TAB_ART.explore, to: "/interests" },
};

/** A kind added after this app was built counts like any quest, and leads nowhere the app does not know (ADR-320). */
export const kindOf = (metric: string): Readonly<{ art: ArtName; to: Href | null }> =>
  Object.hasOwn(KINDS, metric)
    ? KINDS[metric as QuestifyMetric]
    : { art: TAB_ART.quests, to: null };

type Counted = Readonly<{ progress: number; target: number; done: boolean }>;

/** What is still missing of a quest that counts to more than one. */
export const missing = ({ progress, target }: Counted): number => Math.max(0, target - progress);

/**
 * The open quest that is nearest to its end, among all on the page: the one to do next. Nobody has to be told while only one
 * is open, or before the first step of any.
 */
export function nearest<Quest extends Counted>(quests: readonly Quest[]): Quest | null {
  const open = quests.filter(({ done }) => !done);
  if (open.length < 2) return null;
  const share = ({ progress, target }: Counted) => (target > 1 ? progress / target : 0);
  const [first = null, ...others] = open;
  const best = others.reduce(
    (most, quest) => (most && share(quest) > share(most) ? quest : most),
    first,
  );
  return best !== null && share(best) > 0 ? best : null;
}

/** What is still to be done comes first; otherwise the console's order stays. */
export const openFirst = <Quest extends Readonly<{ done: boolean }>>(
  quests: readonly Quest[],
): readonly Quest[] => [
  ...quests.filter(({ done }) => !done),
  ...quests.filter(({ done }) => done),
];
