import { describe, expect, it } from "vitest";
import type { Unsent } from "#src/event/answers.ts";
import type { CommunityCard, CommunityStep } from "#src/event/community.ts";
import type { PaidRound } from "#src/event/finished-rounds.ts";
import { nextCard, soFar, type NextCard } from "#src/event/live-card.ts";
import { NOTHING_LIVE, type LiveState } from "#src/event/polls.ts";
import { paidExtrasOf } from "#src/event/quests-api.ts";
import type { ToldCards } from "#src/event/told-cards.ts";
import { aQuest } from "#src/testing/quests.ts";

const ENDS = "2026-12-24T20:00:00Z";

const halfway: CommunityStep = {
  threshold: 50,
  isGoal: false,
  reward: { kind: "moment", moment: { ar: null, en: "Halfway" } },
  reachedAt: "2026-12-24T19:00:00Z",
  mine: null,
};
const paid: CommunityStep = {
  ...halfway,
  threshold: 100,
  reward: { kind: "points", points: 20 },
  mine: "paid",
};
const finale: CommunityStep = { ...halfway, threshold: 200, isGoal: true };
const goal = (...steps: readonly CommunityStep[]): CommunityCard => ({
  goalId: "goal",
  title: { ar: null, en: "Light the souk" },
  measure: "completions",
  target: 200,
  progress: 128,
  status: "running",
  paidTo: "everyone",
  endsAt: ENDS,
  steps,
  contributed: true,
});

const flash = { questId: "flash", title: { ar: null, en: "Flash" }, closesAt: ENDS };
const boost = {
  boostId: "boost",
  categoryId: "souk",
  category: { ar: null, en: "Souk" },
  multiplier: 2,
  endsAt: ENDS,
};
const everything: LiveState = {
  ...NOTHING_LIVE,
  polls: [{ questId: "poll", closesAt: ENDS }],
  closed: [{ questId: "closed" }],
  community: goal(halfway),
  flash: [flash],
  boosts: [boost],
};

const round: PaidRound = {
  result: {
    eventId: "event",
    questId: "game",
    roundId: "round",
    key: "key",
    inputs: [],
    claimed: null,
    deadlineAt: ENDS,
    offsetMs: 0,
  },
  answer: { kind: "passed", result: null, points: 40, ...paidExtrasOf({}) },
};

/** A photo that did not get through after its page was closed. */
const unsent: Unsent = {
  eventId: "event",
  quest: aQuest("photo"),
  wall: false,
  refused: { kind: "network" },
};

/** Nothing of the player's own ended while they were somewhere else. */
const NOTHING_LEFT = { round: undefined, unsent: undefined };
const next = (live: Partial<LiveState>, memory: ToldCards | null = { told: [] }) =>
  nextCard({ live: { ...NOTHING_LIVE, ...live }, ...NOTHING_LEFT, memory });
const kindOf = (due: NextCard | null) => due?.card.kind;

describe("the card that comes next", () => {
  it("is nothing while nothing happens", () => {
    expect(next({})).toBeNull();
  });

  it("goes from what is the player's own to a poll and then through the news, each once", () => {
    let memory: Required<ToldCards> = { told: [], seen: [] };
    const order: unknown[] = [];
    const see = (own: Partial<Parameters<typeof nextCard>[0]>) => {
      const due = nextCard({ live: everything, ...NOTHING_LEFT, ...own, memory });
      order.push(kindOf(due));
      if (due?.card.kind === "poll") memory = { ...memory, seen: [due.card.questId] };
      memory = { ...memory, told: [...memory.told, ...(due?.tells ?? [])] };
    };
    see({ round, unsent });
    see({ unsent });
    for (let time = 0; time < 6; time += 1) see({});
    expect(order).toEqual([
      "round",
      "unsent",
      "poll",
      "results",
      "community",
      "flash",
      "boost",
      undefined,
    ]);
  });

  it("waits until the phone knows what it told; only what is the player's own does not", () => {
    expect(next(everything, null)).toBeNull();
    const own = { live: everything, ...NOTHING_LEFT, memory: null };
    expect(kindOf(nextCard({ ...own, round }))).toBe("round");
    expect(kindOf(nextCard({ ...own, unsent }))).toBe("unsent");
  });

  it("says when the screens behind are out of date: for points and new quests, not for words", () => {
    expect(next({ community: goal(halfway) })?.changes).toBe(false);
    expect(next({ community: goal(paid) })?.changes).toBe(true);
    expect(next({ flash: [flash] })?.changes).toBe(true);
    expect(next({ boosts: [boost] })?.changes).toBe(true);
    expect(next({ polls: everything.polls })?.changes).toBe(false);
    expect(next({ closed: everything.closed })?.changes).toBe(false);
  });
});

describe("news is only what happens while somebody plays", () => {
  it("tells a phone that meets the event nothing of what happened before, whatever it was", () => {
    // It has looked and found nothing: until the past is noted, nothing of it comes.
    expect(next(everything, {})).toBeNull();
    const past = soFar(everything);
    expect(past.told).toHaveLength(4);
    expect(past.seen).toEqual(["poll"]);
    expect(next(everything, past)).toBeNull();
  });

  it("tells that phone everything that happens from then on, once", () => {
    const past = soFar(everything);
    const later = { ...everything, community: goal(halfway, paid) };
    const due = next(later, past);
    expect(due?.card).toMatchObject({ kind: "community", news: { step: { threshold: 100 } } });
    expect(next(later, { ...past, told: [...past.told, ...(due?.tells ?? [])] })).toBeNull();
    const kindAfter = (since: Partial<LiveState>) =>
      kindOf(next({ ...everything, ...since }, past));
    expect(kindAfter({ polls: [{ questId: "new", closesAt: ENDS }] })).toBe("poll");
    expect(kindAfter({ closed: [{ questId: "new" }] })).toBe("results");
    expect(kindAfter({ flash: [{ ...flash, questId: "new" }] })).toBe("flash");
    expect(kindAfter({ boosts: [{ ...boost, boostId: "new" }] })).toBe("boost");
  });

  it("tells somebody who comes back only the newest step of several, and never the older ones", () => {
    const community = goal(halfway, paid, finale);
    const due = next({ community });
    expect(due?.card).toMatchObject({ news: { step: { threshold: 200 } } });
    expect(due?.tells).toHaveLength(3);
    // One of the older ones paid, so the points on the screens behind are old.
    expect(due?.changes).toBe(true);
    expect(next({ community }, { told: due?.tells ?? [] })).toBeNull();
  });

  it("lets the player's own win come even before the past is noted", () => {
    const due = nextCard({ live: everything, ...NOTHING_LEFT, round, memory: {} });
    expect(kindOf(due)).toBe("round");
  });
});

describe("a poll its player has seen", () => {
  it("does not come back by itself, and the news goes on", () => {
    const { polls } = everything;
    expect(next({ polls }, { told: [], seen: ["poll"] })).toBeNull();
    expect(kindOf(next(everything, { told: [], seen: ["poll"] }))).toBe("results");
    const two = [...polls, { questId: "second", closesAt: ENDS }];
    expect(next({ polls: two }, { told: [], seen: ["poll"] })?.card).toEqual({
      kind: "poll",
      questId: "second",
    });
  });

  it("still tells its results once it has closed", () => {
    const closed = [{ questId: "poll" }];
    expect(next({ closed }, { told: [], seen: ["poll"] })?.card).toEqual({
      kind: "results",
      questId: "poll",
    });
  });
});
