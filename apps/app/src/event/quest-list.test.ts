import { beforeEach, describe, expect, it } from "vitest";
import { fetchQuests } from "#src/event/quests-api.ts";
import { emptyQuestLists, inTurn, noteQuests, questsOf } from "#src/event/quest-list.ts";
import { answered, answering, refused } from "#src/testing/answers.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";

const held = aList(aStage("wells", [aQuest("q1")]));

describe("the last quest list of an event", () => {
  beforeEach(emptyQuestLists);

  it("is whatever the event last answered, for every screen that asks", async () => {
    const quests = await fetchQuests(answering(answered({ ...held, upNextId: "q1" })), "a");
    expect(questsOf("a")).toMatchObject({ upNextId: "q1", categories: [{ id: "wells" }] });
    expect(quests).toEqual({ kind: "quests", view: questsOf("a") });
    expect(questsOf("b")).toBeNull();
  });

  it("stays through a lost connection and a server that cannot answer", async () => {
    noteQuests("a", held);
    await fetchQuests(answering({ kind: "network" }), "a");
    await fetchQuests(answering(refused(503, "unavailable")), "a");
    expect(questsOf("a")).toBe(held);
  });

  it("is what was asked for last, in whatever order the answers come", () => {
    const [older, newer] = [inTurn("a"), inTurn("a")];
    const next = aList(aStage("wells", [aQuest("q1"), aQuest("q2")]));
    newer(next);
    older(held);
    expect(questsOf("a")).toBe(next);
    older(null);
    expect(questsOf("a")).toBe(next);
    // One event's turn takes nothing from another's.
    const other = inTurn("b");
    inTurn("a")(held);
    other(next);
    expect([questsOf("a"), questsOf("b")]).toEqual([held, next]);
  });

  it("goes once the event is no longer the player's, and at sign-out", async () => {
    noteQuests("a", held);
    noteQuests("b", held);
    await fetchQuests(answering(refused(403, "not_enrolled")), "a");
    expect([questsOf("a"), questsOf("b")]).toEqual([null, held]);
    emptyQuestLists();
    expect(questsOf("b")).toBeNull();
  });
});
