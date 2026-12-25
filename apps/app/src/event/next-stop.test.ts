import { describe, expect, it } from "vitest";
import { isAllDone, nextStop, nextStopAfter } from "#src/event/next-stop.ts";
import type { Quest, QuestsView } from "#src/event/quests-api.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";

const done = { state: "done", done: 1 } as const;
const shut = { state: "locked", lock: "order_locked" } as const;
const flash = (closesAt: string): Partial<Quest> => ({ flash: { closesAt } });
const meetings = (today: number): Partial<Quest> => ({
  type: "meet",
  meet: { today, dailyCap: 3 },
});

/** A list whose server names its next quest. */
const naming = (upNextId: string | null, ...quests: readonly Quest[]): QuestsView => ({
  ...aList(aStage("wells", quests)),
  upNextId,
});

const idOf = (quest: Quest | null) => quest?.id ?? null;
/** One that can be done three times. */
const again = (fields: Partial<Quest>) => aQuest("again", { repeatCap: 3, ...fields });

describe("the next stop", () => {
  it("is the quest the server names, even where the list would find another", () => {
    expect(idOf(nextStop(naming("q2", aQuest("q1"), aQuest("q2"))))).toBe("q2");
  });

  it("is nothing once the server finds nothing to do, though a quest still looks open", () => {
    expect(nextStop(naming(null, aQuest("q1")))).toBeNull();
  });

  it("is found in the list when an older server names none, or one the list does not hold", () => {
    const quests = [aQuest("q1", done), aQuest("q2"), aQuest("q3")];
    expect(idOf(nextStop(aList(aStage("wells", quests))))).toBe("q2");
    expect(idOf(nextStop(naming("elsewhere", ...quests)))).toBe("q2");
  });

  it("goes past what waits for the team and past a day's full meetings", () => {
    const quests = [
      aQuest("sent", { waiting: 1 }),
      aQuest("met", meetings(3)),
      aQuest("soon", { state: "not_yet" }),
      aQuest("free", meetings(2)),
    ];
    expect(idOf(nextStop(aList(aStage("wells", quests))))).toBe("free");
    expect(nextStop(aList(aStage("wells", quests.slice(0, 3))))).toBeNull();
    expect(nextStop(aList())).toBeNull();
  });

  it("takes the flash quest that ends first before the first in order", () => {
    const list = aList(
      aStage("wells", [aQuest("q1"), aQuest("late", flash("2026-12-24T18:00:00.000Z"))]),
      aStage("souk", [aQuest("early", flash("2026-12-24T17:00:00.000Z"))]),
    );
    expect(idOf(nextStop(list))).toBe("early");
  });
});

describe("an event with nothing left to do", () => {
  it("has every lantern lit and no next stop, as Home says it", () => {
    expect(isAllDone(naming(null, aQuest("q1", done), again({ ...done, done: 3 })))).toBe(true);
    expect(isAllDone(naming("again", aQuest("q1", done), again({ done: 1 })))).toBe(false);
    // It closed before the player did it once more, or their next answer waits for the team.
    expect(isAllDone(naming(null, aQuest("q1", done), again({ done: 1, state: "closed" })))).toBe(
      true,
    );
    expect(isAllDone(naming(null, aQuest("q1", done), again({ done: 1, waiting: 1 })))).toBe(true);
  });

  it("is not one where a lantern stays dark", () => {
    for (const dark of [{ waiting: 1 }, { state: "closed" }, shut, { state: "not_yet" }])
      expect(isAllDone(naming(null, aQuest("q1", done), aQuest("q2", dark)))).toBe(false);
  });
});

describe("the next stop after a finished quest, from the list the phone holds", () => {
  it("keeps the server's own next, unless that is the one just finished", () => {
    const quests = [aQuest("q1"), aQuest("q2"), aQuest("q3")];
    expect(idOf(nextStopAfter(naming("q3", ...quests), "q1"))).toBe("q3");
    expect(idOf(nextStopAfter(naming("q1", ...quests), "q1"))).toBe("q2");
  });

  it("is the quest a stage in order opens with this one", () => {
    const view = naming("q1", aQuest("q1"), aQuest("q2", shut), aQuest("q3", shut));
    expect(idOf(nextStopAfter(view, "q1"))).toBe("q2");
  });

  it("is not that quest while the answer is only with the event's team", () => {
    const view = naming("q1", aQuest("q1"), aQuest("q2", shut), aQuest("q3"));
    expect(idOf(nextStopAfter(view, "q1"))).toBe("q2");
    expect(idOf(nextStopAfter(view, "q1", false))).toBe("q3");
  });

  it("waits for every quest before it, except one that ended or a flash quest", () => {
    const open = naming("q2", aQuest("q1"), aQuest("q2"), aQuest("q3", shut));
    expect(idOf(nextStopAfter(open, "q2"))).toBe("q1");
    const over = naming(
      "q3",
      aQuest("q1", { state: "closed" }),
      aQuest("q2", { ...flash("2026-12-24T18:00:00.000Z"), state: "not_yet" }),
      aQuest("q3"),
      aQuest("q4", shut),
    );
    expect(idOf(nextStopAfter(over, "q3"))).toBe("q4");
  });

  it("opens nothing for a quest that was not in its way", () => {
    const view: QuestsView = {
      ...aList(
        aStage("wells", [aQuest("q1")]),
        aStage("souk", [aQuest("q2", done), aQuest("q3", { ...shut, lock: "category_locked" })]),
      ),
      upNextId: "q1",
    };
    expect(nextStopAfter(view, "q1")).toBeNull();
  });

  it("offers only what this finish opened where the server had found nothing to do", () => {
    const view = naming(null, aQuest("odd"), aQuest("found"), aQuest("behind", shut));
    expect(nextStopAfter(view, "found")).toBeNull();
    const opened = naming(null, aQuest("found"), aQuest("behind", shut));
    expect(idOf(nextStopAfter(opened, "found"))).toBe("behind");
  });
});
