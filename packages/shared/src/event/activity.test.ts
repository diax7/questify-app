import { describe, expect, it } from "vitest";
import { PENDING_KIND, activityPageSchema } from "#src/event/activity";

const line = {
  id: "812",
  at: "2030-01-01T10:00:00.000Z",
  kind: "quest",
  scoreDelta: 30,
  balanceDelta: 30,
  title: { ar: "أمنية للواحة", en: "A wish for the oasis" },
  multiplier: null,
  bonusSlots: null,
  streakDays: null,
};
const waiting = {
  ...line,
  id: "pending-1f0c",
  kind: PENDING_KIND,
  scoreDelta: 0,
  balanceDelta: 0,
  points: 30,
};

describe("a page of a player's record in an event", () => {
  it("reads a paid line, a waiting answer with its points, and a line with no name", () => {
    const page = { entries: [waiting, line, { ...line, id: "811", title: null }], nextCursor: "a" };
    expect(activityPageSchema.parse(page)).toEqual(page);
  });

  it("reads the prize a line of the shop is about, null on another line and absent from an older server", () => {
    const entries = [
      { ...line, kind: "redeem", rewardId: "1f0c" },
      { ...line, rewardId: null },
      line,
    ];
    expect(activityPageSchema.parse({ entries, nextCursor: null }).entries).toEqual(entries);
  });

  it("keeps a kind this build does not know and drops a field it does not know", () => {
    const page = { entries: [{ ...line, kind: "gift", from: "team" }], nextCursor: null };
    expect(activityPageSchema.parse(page)).toEqual({
      entries: [{ ...line, kind: "gift" }],
      nextCursor: null,
    });
  });
});
