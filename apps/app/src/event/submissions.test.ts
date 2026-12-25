import { describe, expect, it } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import { paidExtrasOf } from "#src/event/quests-api.ts";
import {
  acceptGuidelines,
  mySubmissionsOf,
  photoUnusable,
  sendAnswer,
  sendKey,
  submissionStep,
  type OwnSubmission,
} from "#src/event/submissions.ts";
import { answered, refused } from "#src/testing/answers.ts";

const fresh = () => "new";

const own = (fields: Partial<OwnSubmission> = {}): OwnSubmission => ({
  id: "1",
  questId: "q1",
  status: "pending",
  points: 150,
  text: "Hello",
  reason: null,
  reasonSystem: false,
  resubmit: false,
  ...fields,
});

const ok = (body: unknown) => ({ kind: "ok" as const, status: 201, body, headers: new Headers() });
const error = (code: string) => ({
  kind: "error" as const,
  status: 409,
  code,
  message: { ar: "ع", en: "e" },
  details: {},
  headers: new Headers(),
});

describe("mySubmissionsOf", () => {
  it("reads the list and the pending points", () => {
    expect(mySubmissionsOf({ submissions: [own()], pendingPoints: 150 })).toEqual({
      submissions: [own()],
      pendingPoints: 150,
      photoWall: false,
    });
  });

  it.each([
    null,
    {},
    { submissions: [], pendingPoints: "1" },
    { submissions: [{ ...own(), status: "lost" }], pendingPoints: 0 },
    { submissions: [{ ...own(), points: "150" }], pendingPoints: 0 },
    { submissions: [{ ...own(), resubmit: undefined }], pendingPoints: 0 },
    { submissions: [{ ...own(), id: 1 }], pendingPoints: 0 },
    { submissions: [{ ...own(), questId: undefined }], pendingPoints: 0 },
    { submissions: [{ ...own(), text: 5 }], pendingPoints: 0 },
    { submissions: [{ ...own(), reason: 5 }], pendingPoints: 0 },
    { submissions: [{ ...own(), reasonSystem: "no" }], pendingPoints: 0 },
    { submissions: [null], pendingPoints: 0 },
    { submissions: "none", pendingPoints: 0 },
  ])("reads %j as nothing", (body) => {
    expect(mySubmissionsOf(body)).toBeUndefined();
  });

  it("keeps a null text and a text reason", () => {
    const rows = [own({ text: null, reason: "Blurry", status: "rejected" })];
    expect(mySubmissionsOf({ submissions: rows, pendingPoints: 0 })).toEqual({
      submissions: rows,
      pendingPoints: 0,
      photoWall: false,
    });
  });
});

describe("submissionStep", () => {
  it("offers writing when there is nothing for this quest, or the latest was approved", () => {
    expect(submissionStep("q1", [])).toEqual({ kind: "write" });
    expect(submissionStep("q1", [own({ questId: "q2" })])).toEqual({ kind: "write" });
    expect(submissionStep("q1", [own({ status: "approved" })])).toEqual({ kind: "write" });
  });

  it("follows the latest one for the quest (the list is newest first)", () => {
    expect(
      submissionStep("q1", [own({ status: "pending", points: 40 }), own({ status: "rejected" })]),
    ).toEqual({ kind: "pending", points: 40 });
  });

  it("says whether a rejection can be sent again, and hides a system code", () => {
    expect(submissionStep("q1", [own({ status: "rejected", reason: "Off topic" })])).toEqual({
      kind: "rejected",
      reason: "Off topic",
      usual: null,
      again: false,
      system: false,
    });
    expect(
      submissionStep("q1", [own({ status: "rejected", reason: "x", resubmit: true })]),
    ).toMatchObject({ again: true });
    expect(
      submissionStep("q1", [own({ status: "rejected", reason: "left_event", reasonSystem: true })]),
    ).toEqual({ kind: "rejected", reason: null, usual: null, again: true, system: true });
  });

  it.each([
    ["rejected", "unclear", "unclear"],
    ["removed", "rules", "rules"],
    ["rejected", "nebulous", null],
    ["rejected", null, null],
  ] as const)("keeps a %s answer's words and names its usual reason: %s", (status, key, usual) => {
    const step = submissionStep("q1", [own({ status, reason: "Blurry", reasonKey: key })]);
    expect(step).toMatchObject({ kind: status, reason: "Blurry", usual });
  });

  it("shows a removal with its reason", () => {
    expect(submissionStep("q1", [own({ status: "removed", reason: "Spam" })])).toEqual({
      kind: "removed",
      reason: "Spam",
      usual: null,
    });
  });
});

describe("sendAnswer", () => {
  it("reads a pending and an approved answer, with everything an approval pays", () => {
    const pending = sendAnswer(ok({ status: "pending", points: 150 }));
    expect(pending).toEqual({
      ...paidExtrasOf({}),
      kind: "sent",
      status: "pending",
      points: 150,
    });
    const extras = {
      eventId: null,
      balance: 320,
      rank: 4,
      levelUp: { level: 2, title: { ar: "أ", en: "E" } },
      bonus: { points: 50, category: { ar: "ب", en: "B" }, item: null },
      streakBonus: { points: 10, days: 3 },
    };
    const approved = sendAnswer(ok({ status: "approved", points: 150, ...extras }));
    expect(approved).toEqual({
      ...paidExtrasOf(extras),
      kind: "sent",
      status: "approved",
      points: 150,
    });
  });

  it("tells the guidelines step apart from other refusals", () => {
    expect(sendAnswer(error("guidelines_required"))).toEqual({ kind: "guidelines" });
    const message = { ar: "ع", en: "e" };
    const pending = sendAnswer(error("submission_pending"));
    expect(pending).toEqual({ kind: "refused", code: "submission_pending", message });
    expect(photoUnusable(pending)).toBe(false);
    expect(photoUnusable(sendAnswer(error("photo_unusable")))).toBe(true);
    expect(photoUnusable({ kind: "network" })).toBe(false);
  });

  it("passes network and sign-out through, and reads a malformed body as a network problem", () => {
    expect(sendAnswer({ kind: "network" })).toEqual({ kind: "network" });
    expect(sendAnswer({ kind: "signed_out" })).toEqual({ kind: "signed_out" });
    expect(sendAnswer(ok({ status: "lost", points: 1 }))).toEqual({ kind: "network" });
    expect(sendAnswer(ok({ status: "pending" }))).toEqual({ kind: "network" });
    expect(sendAnswer(ok(null))).toEqual({ kind: "network" });
  });
});

describe("sendKey", () => {
  it("keeps the key for the same text and takes a new one for new text", () => {
    expect(sendKey(undefined, "a", fresh)).toBe("new");
    expect(sendKey({ key: "old", text: "a" }, "a", fresh)).toBe("old");
    expect(sendKey({ key: "old", text: "a" }, "b", fresh)).toBe("new");
  });
});

const NEWEST = { documents: [{ id: "community_guidelines", version: "2" }] };

/** Accepts on a phone that knows no version yet; the server gives these answers one after the other. */
async function accepts(...answers: readonly AuthedResult[]) {
  const versions: unknown[] = [];
  const left = [...answers];
  const said = await acceptGuidelines({
    session: {
      request: async ({ method, body }) => {
        if (method === "GET") return { kind: "network" };
        versions.push(body);
        return left.shift() ?? { kind: "network" };
      },
    },
    store: {
      getItem: async () => null,
      setItem: async () => undefined,
    },
  });
  return { said, versions };
}

describe("acceptGuidelines", () => {
  it("accepts the version the server names when a newer one is in force", async () => {
    const newer = refused(409, "acceptance_required", NEWEST);
    expect(await accepts(newer, answered({}))).toEqual({
      said: null,
      versions: [{ guidelines: "" }, { guidelines: "2" }],
    });
  });

  it("says why it was not recorded, and not always that there is no connection", async () => {
    expect((await accepts(refused(429, "rate_limited"))).said).toMatchObject({
      kind: "refused",
      code: "rate_limited",
    });
    expect((await accepts({ kind: "network" })).said).toEqual({ kind: "network" });
  });
});
