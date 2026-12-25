import { afterEach, describe, expect, it } from "vitest";
import { awardOf } from "#src/event/award.ts";
import { emptyPurses, noteBalance } from "#src/event/purse.ts";
import { paidExtrasOf } from "#src/event/quests-api.ts";
import { usePurseSteps } from "#src/seal/use-purse-steps.ts";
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
