import { describe, expect, it } from "vitest";
import {
  answerQuestId,
  feelOf,
  kindOf,
  scanDecision,
  scanStep,
  stillHeld,
  type ReadCode,
  type ScanAnswer,
  type ScanDecision,
  type ScanStep,
} from "#src/event/scan-flow.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";

const ID = "5f0c2b1e-8d4a-4c3b-9e7f-0a1b2c3d4e5f";
const STAGING = "https://questify-web-staging-4ecphq.cranl.net";

/** A token laid out as `apps/api/src/quests/qr.ts` signs it: format, quest id, version, a 16-byte tag. */
function token(format: number): string {
  return Buffer.concat([
    Buffer.from([format]),
    Buffer.from(ID.replaceAll("-", ""), "hex"),
    Buffer.from([0, 0, 0, 1]),
    Buffer.alloc(16, 7),
  ]).toString("base64url");
}

const INVITE = "A".repeat(50);
const MEET = `questify/meet/v1/${"A".repeat(22)}`;

describe("scanDecision", () => {
  it.each<[string, string, ScanDecision]>([
    ["a quest code", `${STAGING}/q/${token(0x01)}`, { kind: "read", id: ID, token: token(0x01) }],
    [
      "a passport step's code",
      `${STAGING}/q/${token(0x04)}`,
      { kind: "read", id: ID, token: token(0x04) },
    ],
    [
      "a hidden category's secret code",
      `${STAGING}/q/${token(0x05)}`,
      { kind: "read", id: ID, token: token(0x05) },
    ],
    [
      "a station's rotating code",
      `${STAGING}/s/${token(0x07)}`,
      { kind: "read", id: ID, token: token(0x07) },
    ],
    ["another player's meet code", MEET, { kind: "read", id: "meet", token: MEET }],
    ["a join link", "https://questify.nafes.com/ar/e/NAJD1", { kind: "join", code: "NAJD1" }],
    [
      "a personal operator code",
      `https://questify.sa/ar/op#${INVITE}`,
      { kind: "invite", token: INVITE },
    ],
    [
      "an operator app link",
      `questify://operator-invite/${INVITE}`,
      { kind: "invite", token: INVITE },
    ],
    ["a quest code of an unknown host", `https://example.com/q/${token(0x01)}`, { kind: "other" }],
    ["a bare word", "hello world", { kind: "other" }],
    ["nothing", "", { kind: "other" }],
  ])("%s", (_name, data, expected) => {
    expect(scanDecision(data, STAGING)).toEqual(expected);
  });

  it("only trusts the extra origin when the build names it", () => {
    expect(scanDecision(`${STAGING}/q/${token(0x01)}`, null)).toEqual({ kind: "other" });
  });
});

const code: ReadCode = { id: "q1", token: "t1" };
const COMPLETED = { kind: "completed", points: 25 } as Extract<ScanAnswer, { kind: "completed" }>;
const STAMPED: ScanAnswer = { kind: "stamped", questId: "p1", done: 4, needed: 5, fresh: true };
const REVEALED: ScanAnswer = { kind: "revealed", name: { ar: "السر", en: null }, fresh: true };

const STEPS = {
  aiming: { kind: "aiming" },
  checking: { kind: "checking", code },
  won: { kind: "won", code },
  stamped: STAMPED,
  revealed: REVEALED,
  refused: { kind: "refused", answer: { kind: "limit" } },
  lost: { kind: "lost", code },
} satisfies Record<string, ScanStep>;

const except = (kind: keyof typeof STEPS): readonly ScanStep[] =>
  Object.values(STEPS).filter((step) => step.kind !== kind);

describe("scanStep", () => {
  it("checks a code only while the camera looks for one", () => {
    const other: ReadCode = { id: "q2", token: "t2" };
    expect(scanStep(STEPS.aiming, { type: "read", code: other })).toEqual({
      kind: "checking",
      code: other,
    });
    for (const step of except("aiming")) {
      expect(scanStep(step, { type: "read", code: other }), step.kind).toBe(step);
    }
  });

  it.each<[string, ScanAnswer, ScanStep]>([
    ["a payment", COMPLETED, STEPS.won],
    ["a passport's step", STAMPED, STAMPED],
    ["a hidden stage", REVEALED, REVEALED],
    ["a lost connection", { kind: "network" }, STEPS.lost],
    ["a refusal", { kind: "limit" }, STEPS.refused],
  ])("ends in what the server said: %s", (_name, answer, expected) => {
    expect(scanStep(STEPS.checking, { type: "answered", answer })).toEqual(expected);
    for (const step of except("checking")) {
      expect(scanStep(step, { type: "answered", answer }), step.kind).toBe(step);
    }
  });

  it("asks again only about a lost answer, with the same code", () => {
    expect(scanStep(STEPS.lost, { type: "retry" })).toEqual(STEPS.checking);
    for (const step of except("lost")) {
      expect(scanStep(step, { type: "retry" }), step.kind).toBe(step);
    }
  });

  it("aims again from every step but the one that waits for the server", () => {
    expect(scanStep(STEPS.checking, { type: "again" })).toBe(STEPS.checking);
    for (const step of except("checking")) {
      expect(scanStep(step, { type: "again" }), step.kind).toEqual({ kind: "aiming" });
    }
  });
});

describe("feelOf", () => {
  it.each<[string, ScanAnswer, "good" | "bad" | null]>([
    ["a passport's step", STAMPED, "good"],
    ["a stage found before", { ...REVEALED, fresh: false }, "good"],
    ["a stage found now, which has its own moment", REVEALED, null],
    ["a payment, which has its seal", COMPLETED, null],
    ["a lost answer, which is none", { kind: "network" }, null],
    ["a refusal", { kind: "limit" }, "bad"],
    ["a code nobody knows", { kind: "wrong_code", problem: null }, "bad"],
    ["a quest that is gone", { kind: "reload" }, "bad"],
  ])("%s", (_name, answer, feel) => {
    expect(feelOf(answer)).toBe(feel);
  });
});

describe("answerQuestId", () => {
  it.each<[string, object, string]>([
    ["a station or meet answer names its quest", { kind: "completed", questId: "q9" }, "q9"],
    ["a plain answer keeps the id the code held", { kind: "completed" }, "q1"],
    ["a quest id that is not text is ignored", { kind: "completed", questId: 7 }, "q1"],
    ["a missing quest id is ignored", { kind: "completed", questId: undefined }, "q1"],
  ])("%s", (_name, answer, expected) => {
    expect(answerQuestId(answer, "q1")).toBe(expected);
  });
});

describe("kindOf", () => {
  const quests = aList(aStage("c", [aQuest(ID, { type: "challenge" })]));

  it("knows a meeting and a passport by the code itself", () => {
    expect(kindOf({ id: "meet", token: MEET }, null)).toBe("meet");
    expect(kindOf({ id: ID, token: token(0x04) }, null)).toBe("passport");
  });

  it("finds any other in the list the phone holds, and does not guess without it", () => {
    expect(kindOf({ id: ID, token: token(0x01) }, quests)).toBe("challenge");
    expect(kindOf({ id: "q9", token: token(0x01) }, quests)).toBeUndefined();
    expect(kindOf({ id: ID, token: token(0x01) }, null)).toBeUndefined();
  });
});

describe("stillHeld", () => {
  const held = { data: "a", at: 1000 };

  it("is the code that was just answered, for as long as it stays in the picture", () => {
    expect(stillHeld(held, "a", 1000)).toBe(true);
    expect(stillHeld(held, "a", 3499)).toBe(true);
    expect(stillHeld(held, "a", 3500)).toBe(false);
  });

  it("is never another code, nor the first one", () => {
    expect(stillHeld(held, "b", 1000)).toBe(false);
    expect(stillHeld(null, "a", 1000)).toBe(false);
  });
});
