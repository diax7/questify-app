import { MESSAGES, QUEST_TYPE_NAMES, reviewDemoView, type ReviewDemoRaw } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  CHECKLIST_GROUPS,
  daysOf,
  itemKeyOf,
  readPrepared,
  readReviewDemo,
  versionOf,
} from "#src/lib/console-review-demo.ts";

const ID = "6f1f2d0e-5a4b-4f4e-9c1a-0a1b2c3d4e5f";
const raw: ReviewDemoRaw = {
  exists: true,
  organizerId: ID,
  eventId: ID,
  joinCode: "DEMO1A2B3C",
  eventName: { ar: "عرض مراجعة التطبيق", en: "App Review Demo" },
  endsAt: "2027-01-01T00:00:00.000Z",
  contact: "+966500000710",
  reviewer: null,
  windowUntil: null,
  codeSet: false,
  preparedFor: null,
  preparedAt: null,
  fictionalPlayers: 12,
  readiness: {
    questTypes: ["scan_qr", "quiz"],
    verifications: ["quest_qr"],
    rewards: 2,
    livePoll: true,
    communityGoal: false,
    flashQuest: false,
    boost: false,
    nfcTag: false,
    station: false,
    sessions: false,
    overrides: { shop: true },
  },
};

describe("readReviewDemo", () => {
  it("reads the console's answer and refuses any other shape", () => {
    expect(readReviewDemo({ demo: { exists: false } })).toEqual({ exists: false });
    expect(readReviewDemo({ demo: reviewDemoView(raw, true) })).toMatchObject({ exists: true });
    expect(readReviewDemo({ demo: { exists: true } })).toBeUndefined();
    expect(readReviewDemo(undefined)).toBeUndefined();
  });
});

describe("readPrepared", () => {
  it("takes only a six-digit code", () => {
    const demo = reviewDemoView(raw, true);
    expect(readPrepared({ code: "042424", windowUntil: "x", demo })).toMatchObject({
      code: "042424",
    });
    expect(readPrepared({ code: "4242", windowUntil: "x", demo })).toBeUndefined();
  });
});

describe("a round of review", () => {
  it("is for a version of 1 to 20 characters", () => {
    expect(versionOf(" 1.4.0 ")).toBe("1.4.0");
    expect(versionOf("x".repeat(20))).toBe("x".repeat(20));
    expect(versionOf("  ")).toBeUndefined();
    expect(versionOf("x".repeat(21))).toBeUndefined();
  });

  it("is open for 1 to 30 days", () => {
    expect(daysOf("1")).toBe(1);
    expect(daysOf("30")).toBe(30);
    for (const typed of ["0", "31", "2.5", ""]) {
      expect(daysOf(typed)).toBeUndefined();
    }
  });
});

function linesOf(locationQuests: boolean) {
  const view = reviewDemoView(raw, locationQuests);
  return view.exists ? view.checklist : [];
}

describe("the readiness checklist", () => {
  const checklist = linesOf(true);

  it("lists every quest type, then the verifications, then the review-day items", () => {
    expect(checklist.filter((item) => item.kind === "questType").map((item) => item.key)).toEqual(
      QUEST_TYPE_NAMES,
    );
    expect(checklist.find((item) => item.key === "quiz")).toMatchObject({ present: true });
    expect(checklist.find((item) => item.key === "meet")).toMatchObject({ present: false });
    expect(checklist.find((item) => item.key === "rewards")).toMatchObject({ present: true });
    expect(checklist.find((item) => item.key === "station")).toMatchObject({ present: false });
    expect(CHECKLIST_GROUPS.map((group) => group.kind)).toEqual([
      "questType",
      "verification",
      "reviewDay",
    ]);
  });

  it("asks for no check-in at a spot while the app has none", () => {
    const keys = linesOf(false).map((item) => item.key);
    expect(keys).not.toContain("location");
    expect(keys).toHaveLength(checklist.length - 1);
  });

  it("names every line in both languages", () => {
    for (const item of checklist) {
      const key = itemKeyOf(item);
      expect(key, item.key).toBeDefined();
      expect(MESSAGES[key ?? "console.reviewDemo.title"].ar).not.toBe("");
    }
    expect(itemKeyOf({ kind: "reviewDay", key: "unknown", present: false })).toBeUndefined();
    expect(itemKeyOf({ kind: "questType", key: "unknown", present: false })).toBeUndefined();
  });
});
