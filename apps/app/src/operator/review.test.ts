import { describe, expect, it } from "vitest";
import {
  canReject,
  fetchReviewQueue,
  isTitle,
  reviewAnswer,
  reviewQueueOf,
  sendReview,
  tableOf,
  type ReviewItem,
} from "#src/operator/review.ts";

const ITEM = {
  id: "7",
  questId: "q",
  questTitle: { ar: null, en: "Tell us" },
  enrollmentId: "e",
  username: "sara",
  avatar: "falcon",
  text: "Hello",
  points: 150,
  status: "pending",
  auto: false,
  marked: true,
};

const error = (code: string) => ({
  kind: "error" as const,
  status: 409,
  code,
  message: { ar: "ع", en: "e" },
  details: {},
  headers: new Headers(),
});

const readOne = (more: object) => reviewQueueOf({ submissions: [{ ...ITEM, ...more }] })?.[0];

describe("reviewQueueOf", () => {
  it("reads the items the screen shows", () => {
    expect(reviewQueueOf({ submissions: [ITEM], nextCursor: null })).toEqual([
      {
        id: "7",
        questTitle: { ar: null, en: "Tell us" },
        username: "sara",
        avatar: "falcon",
        text: "Hello",
        points: 150,
        marked: true,
        photoUrl: null,
        final: false,
        keyed: false,
      },
    ]);
    expect(
      reviewQueueOf({ submissions: [{ ...ITEM, text: null, photoUrl: "https://s3.test/p.jpg" }] }),
    ).toMatchObject([{ text: null, photoUrl: "https://s3.test/p.jpg" }]);
    expect(reviewQueueOf({ submissions: [{ ...ITEM, username: null, text: null }] })).toHaveLength(
      1,
    );
  });

  it("knows from the server whether a rejection is final, and whether it keeps a reason's key", () => {
    expect(readOne({ resubmit: false, reasonKey: null })).toMatchObject({
      final: true,
      keyed: true,
    });
    expect(readOne({ resubmit: true, reasonKey: null })).toMatchObject({
      final: false,
      keyed: true,
    });
    // An older server says neither.
    expect(readOne({})).toMatchObject({ final: false, keyed: false });
  });

  it.each([
    null,
    {},
    { submissions: [{ ...ITEM, points: "150" }] },
    { submissions: [{ ...ITEM, questTitle: null }] },
    { submissions: [{ ...ITEM, marked: undefined }] },
  ])("reads %j as nothing", (body) => {
    expect(reviewQueueOf(body)).toBeUndefined();
  });
});

describe("reviewAnswer", () => {
  it("moves on when someone else got there first or it can no longer be approved", () => {
    expect(reviewAnswer(error("already_reviewed"))).toMatchObject({ kind: "gone" });
    expect(reviewAnswer(error("not_approvable"))).toMatchObject({ kind: "gone" });
    expect(reviewAnswer(error("not_found"))).toMatchObject({ kind: "gone" });
  });

  it("shows other refusals, and passes the rest through", () => {
    expect(reviewAnswer(error("ability_off"))).toMatchObject({
      kind: "refused",
      message: { ar: "ع", en: "e" },
    });
    expect(reviewAnswer(error("not_operator"))).toEqual({ kind: "removed" });
    expect(reviewAnswer({ ...error("internal"), status: 500 })).toEqual({ kind: "network" });
    expect(reviewAnswer({ kind: "network" })).toEqual({ kind: "network" });
    expect(reviewAnswer({ kind: "signed_out" })).toEqual({ kind: "signed_out" });
    expect(reviewAnswer({ kind: "ok", status: 200, body: {}, headers: new Headers() })).toEqual({
      kind: "done",
    });
  });
});

/** What the server is sent for a decision that says this besides. */
const sentFor = async (more: Partial<Parameters<typeof sendReview>[1]>) => {
  const sent: unknown[] = [];
  const request = async (asked: Readonly<{ body?: unknown }>) => {
    sent.push(asked.body);
    return error("already_reviewed");
  };
  const asked = {
    eventId: "e1",
    submissionId: "7",
    decision: "reject",
    reason: " Too dark ",
    key: "k",
  };
  await sendReview({ request }, { ...asked, ...more } as Parameters<typeof sendReview>[1]);
  return sent[0];
};

describe("sendReview", () => {
  it("names the usual reason beside its words, and nothing the server might not know", async () => {
    expect(await sentFor({ reasonKey: "unclear" })).toEqual({
      decision: "reject",
      reason: "Too dark",
      reasonKey: "unclear",
    });
    expect(await sentFor({})).toEqual({ decision: "reject", reason: "Too dark" });
    expect(await sentFor({ decision: "approve", reasonKey: "unclear" })).toEqual({
      decision: "approve",
    });
  });
});

describe("canReject", () => {
  it("needs a reason of 1 to 300 characters", () => {
    expect(canReject("  ")).toBe(false);
    expect(canReject("No")).toBe(true);
    expect(canReject("x".repeat(300))).toBe(true);
    expect(canReject("x".repeat(301))).toBe(false);
  });
});

describe("isTitle", () => {
  it("wants a record whose two languages are text or null", () => {
    expect(isTitle({ ar: null, en: "Tell us" })).toBe(true);
    expect(isTitle({ ar: "س", en: null })).toBe(true);
    expect(isTitle({ ar: "س" })).toBe(false);
    expect(isTitle({ ar: 1, en: null })).toBe(false);
    expect(isTitle({ ar: null, en: 2 })).toBe(false);
    expect(isTitle(null)).toBe(false);
    expect(isTitle("Tell us")).toBe(false);
  });
});

const read = (id: string): ReviewItem => ({
  id,
  questTitle: ITEM.questTitle,
  username: "sara",
  avatar: "falcon",
  text: "Hello",
  points: 150,
  marked: false,
  photoUrl: null,
  final: false,
  keyed: false,
});

/** A server with one page of answers after another. */
const server = (...pages: readonly (readonly string[])[]) => {
  const paths: string[] = [];
  const request = async ({ path }: { path: string }) => {
    paths.push(path);
    const at = paths.length - 1;
    const submissions = (pages[at] ?? []).map((id) => ({ ...ITEM, id }));
    const nextCursor = at < pages.length - 1 ? `after-${at}` : null;
    const headers = new Headers();
    return { kind: "ok" as const, status: 200, body: { submissions, nextCursor }, headers };
  };
  return { paths, session: { request } };
};
const ids = (answer: Awaited<ReturnType<typeof fetchReviewQueue>>) =>
  answer.kind === "queue" ? answer.items.map(({ id }) => id) : answer.kind;
const answering = (answer: unknown) => ({ request: async () => answer as never });

describe("fetchReviewQueue", () => {
  it("reads the oldest ones, and says whether more wait behind them", async () => {
    const { paths, session } = server(["1", "2"], ["3"]);
    const answer = await fetchReviewQueue(session, "e1");
    expect(ids(answer)).toEqual(["1", "2"]);
    expect(answer).toMatchObject({ more: true });
    expect(paths).toEqual(["/v1/operator/events/e1/submissions"]);
    expect(await fetchReviewQueue(server(["1"]).session, "e1")).toMatchObject({ more: false });
  });

  it("reads on until the one the Inbox opened is there, and puts it first", async () => {
    const { paths, session } = server(["1", "2"], ["3", "4"], ["5"]);
    expect(ids(await fetchReviewQueue(session, "e1", "4"))).toEqual(["4", "1", "2", "3"]);
    expect(paths).toEqual([
      "/v1/operator/events/e1/submissions",
      "/v1/operator/events/e1/submissions?cursor=after-0",
    ]);
  });

  it("stops looking for one that is gone", async () => {
    const pages = Array.from({ length: 9 }, (_, page) => [String(page)]);
    const { paths, session } = server(...pages);
    expect(ids(await fetchReviewQueue(session, "e1", "x"))).toEqual(["0", "1", "2", "3"]);
    expect(paths).toHaveLength(4);
  });

  it("passes on what went wrong", async () => {
    expect(await fetchReviewQueue(answering(error("not_operator")), "e1")).toEqual({
      kind: "removed",
    });
    expect(await fetchReviewQueue(answering({ kind: "network" }), "e1")).toEqual({
      kind: "network",
    });
    const strange = { kind: "ok", status: 200, body: {}, headers: new Headers() };
    expect(await fetchReviewQueue(answering(strange), "e1")).toEqual({ kind: "network" });
  });
});

describe("tableOf", () => {
  const [first, second, third] = [read("1"), read("2"), read("3")];
  const none = new Set<string>();

  it("shows the oldest, knows the next, and counts them all", () => {
    expect(tableOf([first, second, third], none, null, null)).toEqual({
      current: first,
      next: second,
      waiting: 3,
    });
    expect(tableOf([], none, null, null)).toEqual({ current: null, next: null, waiting: 0 });
  });

  it("never swaps the answer that is looked at, even when someone else was faster", () => {
    expect(tableOf([second, third], none, first, null)).toEqual({
      current: first,
      next: second,
      waiting: 3,
    });
    expect(tableOf([first, second], none, second, null)).toMatchObject({
      current: second,
      next: first,
    });
  });

  it("lets go of one the server refused to have decided here, as soon as it lists it no more", () => {
    expect(tableOf([first, second], none, first, "1")).toMatchObject({ current: first });
    expect(tableOf([second, third], none, first, "1")).toEqual({
      current: second,
      next: third,
      waiting: 2,
    });
    expect(tableOf([], none, first, "1")).toEqual({ current: null, next: null, waiting: 0 });
    expect(tableOf([second], none, first, "3")).toMatchObject({ current: first });
  });

  it("does not bring back what was dealt with here, though an older read still has it", () => {
    expect(tableOf([first, second], new Set(["1"]), null, null)).toEqual({
      current: second,
      next: null,
      waiting: 1,
    });
  });
});
