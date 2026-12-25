import { afterEach, describe, expect, it } from "vitest";
import { awardOf } from "#src/event/award.ts";
import { emptyPurses, noteBalance } from "#src/event/purse.ts";
import { paidExtrasOf } from "#src/event/quests-api.ts";
import { useFirstPurse, usePurseSteps } from "#src/seal/use-purse-steps.ts";
import { aQuest } from "#src/testing/quests.ts";
import { runHook } from "#src/testing/run-hook.ts";

const EVENT = "event-1";
const coffee = aQuest("coffee", { points: 40 });
const bonus = { points: 50, category: { ar: null, en: "souk" } };
const won = (body: Record<string, unknown>) =>
  awardOf(coffee, { ...paidExtrasOf(body), points: 40 }, { eventId: EVENT, balance: 120, rank: 9 });

afterEach(emptyPurses);

describe("the purse on the seal of a quest the event's team finished", () => {
  it("goes to the balance the server names as soon as that has come", async () => {
    noteBalance(EVENT, 120);
    const award = won({ bonus });
    const hook = await runHook(() => usePurseSteps(EVENT, award));
    expect(hook.now()).toEqual({ before: 120, sealed: 120, after: 120 });
    await hook.does(() => noteBalance(EVENT, 197));
    expect(hook.now()).toEqual({ before: 120, sealed: 147, after: 197 });
    await hook.leaves();
  });

  it("is the answer's own number where that names one", async () => {
    noteBalance(EVENT, 300);
    const award = won({ balance: 160 });
    const hook = await runHook(() => usePurseSteps(EVENT, award));
    expect(hook.now()).toEqual({ before: 120, sealed: 160, after: 160 });
    await hook.leaves();
  });
});

describe("the purse of the first beat", () => {
  it("keeps its number while a code is checked, also once the answer has been noted", async () => {
    noteBalance(EVENT, 120);
    let award: ReturnType<typeof won> | null = null;
    const hook = await runHook(() => useFirstPurse(EVENT, award));
    expect(hook.now()).toEqual({ before: 120, after: 120 });
    // The answer goes into the purse as it is read, and the seal tells of it a moment later.
    await hook.does(() => noteBalance(EVENT, 160));
    expect(hook.now()).toEqual({ before: 120, after: 120 });
    award = won({ balance: 160 });
    await hook.draws();
    expect(hook.now()).toEqual({ before: 120, after: 160 });
    await hook.leaves();
  });

  it("takes the first number that comes, and shows none before", async () => {
    const hook = await runHook(() => useFirstPurse(EVENT, null));
    expect(hook.now()).toBeNull();
    await hook.does(() => noteBalance(EVENT, 40));
    expect(hook.now()).toEqual({ before: 40, after: 40 });
    await hook.leaves();
  });
});
