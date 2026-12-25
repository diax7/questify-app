import { describe, expect, it } from "vitest";
import { alsoOpen } from "#src/event/also-open.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";

const ids = (view: ReturnType<typeof aList> | null, named: readonly string[] = []) =>
  alsoOpen(view, named).map((quest) => quest.id);

describe("the quests that are open as well", () => {
  it("gives the first two in the organizer's order, without those Home names already", () => {
    const view = aList(aStage("gate", [aQuest("a"), aQuest("b")]), aStage("souk", [aQuest("c")]));
    expect(ids(view)).toEqual(["a", "b"]);
    expect(ids(view, ["a"])).toEqual(["b", "c"]);
    expect(ids(view, ["a", "b", "c"])).toEqual([]);
    expect(ids(null)).toEqual([]);
  });

  it("offers nothing that cannot be done now: an answer in review, a locked or finished one, a day of meetings used up", () => {
    const met = { today: 5, dailyCap: 5 } as never;
    const view = aList(
      aStage("gate", [
        aQuest("sent", { type: "photo", waiting: 1 }),
        aQuest("locked", { state: "locked" }),
        aQuest("done", { state: "done" }),
        aQuest("met", { type: "meet_attendee", meet: met }),
        aQuest("free"),
      ]),
    );
    expect(ids(view)).toEqual(["free"]);
  });

  it("leaves what runs for a short while to its own place", () => {
    const flash = { closesAt: "2027-03-04T12:30:00Z" };
    expect(ids(aList(aStage("gate", [aQuest("race", { flash }), aQuest("free")])))).toEqual([
      "free",
    ]);
  });
});
