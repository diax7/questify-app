import { describe, expect, it } from "vitest";
import { waitingReads, waitsIn } from "#src/lib/event-waiting.ts";

describe("waitingReads", () => {
  it("asks only for what can need the team at this point of the event", () => {
    expect(waitingReads("draft", true)).toEqual(["inbox", "readiness"]);
    expect(waitingReads("scheduled", false)).toEqual(["inbox", "readiness"]);
    expect(waitingReads("live", false)).toEqual(["inbox", "control"]);
    expect(waitingReads("ended", true)).toEqual(["inbox", "results"]);
    expect(waitingReads("archived", true)).toEqual([]);
  });

  it("counts the results only for the owner, who alone can confirm them", () => {
    expect(waitingReads("ended", false)).toEqual(["inbox"]);
  });
});

describe("waitsIn", () => {
  it("puts each number of the inbox on the page that answers it, without what Questify holds", () => {
    const body = {
      tickets: { question: 2, problem: 1, prize: 0, report_player: 1 },
      withQuestify: 5,
      joinRequests: { pending: 3, private: true },
      submissions: 4,
      flags: 1,
    };
    expect(waitsIn("inbox", body)).toEqual({ help: 4, submissions: 4, flags: 1, players: 3 });
  });

  it("counts a new kind of request too, and nothing that is not a number", () => {
    const body = { tickets: { question: 1, lost_item: 2, note: "3" }, submissions: "4", flags: -1 };
    expect(waitsIn("inbox", body)).toEqual({ help: 3, submissions: 0, flags: 0, players: 0 });
  });

  it("reads low stock, what is still needed, and results that wait for the owner", () => {
    expect(waitsIn("control", { counts: { lowStock: 2 } })).toEqual({ rewards: 2 });
    expect(waitsIn("readiness", { counts: { blocking: 3, warning: 9 } })).toEqual({ "": 3 });
    expect(waitsIn("results", { state: "open" })).toEqual({ prizes: 1 });
    for (const state of ["not_ended", "confirmed", "revealed"]) {
      expect(waitsIn("results", { state })).toEqual({ prizes: 0 });
    }
  });

  it("says nothing about an answer it cannot read", () => {
    expect(waitsIn("inbox", undefined)).toEqual({});
    expect(waitsIn("control", "busy")).toEqual({});
    expect(waitsIn("control", {})).toEqual({ rewards: 0 });
  });
});
