import type { Unsent } from "#src/event/answers.ts";
import { communityNews, type CommunityCard, type CommunityNews } from "#src/event/community.ts";
import type { PaidRound } from "#src/event/finished-rounds.ts";
import {
  boostKey,
  flashKey,
  nextDrop,
  type LiveBoost,
  type LiveFlash,
} from "#src/event/flash-boost.ts";
import type { LiveState } from "#src/event/polls.ts";
import type { ToldCards } from "#src/event/told-cards.ts";

/** What comes by itself over the event's tabs: a poll, news from the event, or how something ended that was left behind. */
export type LiveCard =
  | Readonly<{ kind: "round"; round: PaidRound }>
  | Readonly<{ kind: "unsent"; unsent: Unsent }>
  | Readonly<{ kind: "poll" | "results"; questId: string }>
  | Readonly<{ kind: "community"; news: CommunityNews; goal: CommunityCard }>
  | Readonly<{ kind: "flash"; flash: LiveFlash }>
  | Readonly<{ kind: "boost"; boost: LiveBoost }>;

export type NextCard = Readonly<{
  card: LiveCard;
  /** The keys of the news that is told once this card is open. */
  tells: readonly string[];
  /** The quests, the points or the places on the screens behind are not what they show any more. */
  changes: boolean;
}>;

const resultsKey = (questId: string): string => `results:${questId}`;

/**
 * Everything that has happened in an event by now, a poll that is still open among it. A phone that meets the event for
 * the first time notes all of it and opens nothing (ADR-877): a guest who has just come in looks around first, and what
 * still runs stands on Home and on the trail.
 */
export const soFar = (live: LiveState): Required<ToldCards> => ({
  told: [
    ...live.closed.map(({ questId }) => resultsKey(questId)),
    ...communityNews(live.community, []).map(({ key }) => key),
    ...live.flash.map(({ questId }) => flashKey(questId)),
    ...live.boosts.map(({ boostId }) => boostKey(boostId)),
  ],
  seen: live.polls.map(({ questId }) => questId),
});

/** Of several steps reached since this phone last looked, only the newest is told. */
function goalNews(goal: CommunityCard | null, told: readonly string[]): NextCard | null {
  const steps = communityNews(goal, told);
  const newest = steps.at(-1);
  if (goal === null || newest === undefined) return null;
  return {
    card: { kind: "community", news: newest, goal },
    tells: steps.map(({ key }) => key),
    changes: steps.some(({ kind }) => kind === "paid"),
  };
}

/** What happened since, each told once: a poll's results, a step everybody reached together, a flash quest, a boost. */
function news(live: LiveState, told: readonly string[]): NextCard | null {
  const closed = live.closed.find(({ questId }) => !told.includes(resultsKey(questId)));
  if (closed !== undefined) {
    const { questId } = closed;
    return { card: { kind: "results", questId }, tells: [resultsKey(questId)], changes: false };
  }
  const reached = goalNews(live.community, told);
  if (reached !== null) return reached;
  const drop = nextDrop(live, told);
  if (drop === undefined) return null;
  const { key, ...card } = drop;
  return { card, tells: [key], changes: true };
}

type Waiting = Readonly<{
  live: LiveState;
  /** A game that was counted after its player had left it. */
  round: PaidRound | undefined;
  /** An answer that did not get through after its player had left the quest. */
  unsent: Unsent | undefined;
  /** What this phone has told already; null until it has looked, and without `told` until the past is noted. */
  memory: ToldCards | null;
}>;

/** The next card, one at a time: what is the player's own first, then a poll, which has a clock, then the news. */
export function nextCard({ live, round, unsent, memory }: Waiting): NextCard | null {
  if (round !== undefined) return { card: { kind: "round", round }, tells: [], changes: true };
  if (unsent !== undefined) return { card: { kind: "unsent", unsent }, tells: [], changes: false };
  if (memory?.told === undefined) return null;
  const { told, seen = [] } = memory;
  const poll = live.polls.find(({ questId }) => !seen.includes(questId));
  if (poll === undefined) return news(live, told);
  return { card: { kind: "poll", questId: poll.questId }, tells: [], changes: false };
}
