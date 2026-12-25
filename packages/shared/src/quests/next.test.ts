import { describe, expect, it } from "vitest";
import { questsNextSchema } from "#src/quests/next";

describe("the next quest in the quests answer", () => {
  it("reads the next quest and each quest's answers in review, whatever else the answer holds", () => {
    const answer = {
      event: { statusNow: "live" },
      upNextId: "q-1",
      categories: [{ id: "c-1", quests: [{ id: "q-1", waiting: 0, state: "open" }] }],
    };
    expect(questsNextSchema.parse(answer)).toEqual({
      upNextId: "q-1",
      categories: [{ quests: [{ id: "q-1", waiting: 0 }] }],
    });
  });

  it("reads what the answers in review will pay and which quest is a live poll", () => {
    const quests = [
      { id: "q-1", waiting: 1, waitingPoints: 60, livePoll: false },
      { id: "q-2", waiting: 0, waitingPoints: null, livePoll: true },
    ];
    expect(questsNextSchema.parse({ upNextId: "q-2", categories: [{ quests }] })).toEqual({
      upNextId: "q-2",
      categories: [{ quests }],
    });
  });

  it("reads null when nothing is open for the player", () => {
    expect(questsNextSchema.parse({ upNextId: null, categories: [] }).upNextId).toBeNull();
  });
});
