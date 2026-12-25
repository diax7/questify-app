import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOBODY_ANSWERS, keysOf, mode, newEvening, server } from "#src/testing/operator.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { holdClock, opened } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { MESSAGES } from "@questify/shared";

const { useReview } = await import("#src/operator/use-review.ts");

const DECIDED = /\/review$/u;
const LIST = /submissions(\?|$)/u;
/** What a newer server says about every answer besides. */
const newer = { says: {} };
const one = (id: string) => ({
  id,
  questTitle: { ar: "س", en: "Tell us" },
  username: "sara",
  avatar: "falcon",
  text: `Answer ${id}`,
  points: 150,
  marked: false,
  ...newer.says,
});
const list = (...ids: string[]) => ({ submissions: ids.map(one), nextCursor: null });
const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);
/** Until the next answer has taken the place of one that was decided. */
const WORN = 700;

/** The queue as the operator finds it. `waits` can change behind their back; `decided` is what a decision comes to. */
async function queue(...ids: string[]) {
  const table = { waits: ids, decided: answered({ status: "approved" }) };
  server.says = ({ path }) => (LIST.test(path) ? answered(list(...table.waits)) : table.decided);
  const say = vi.fn();
  const hook = await runHook(() => useReview(say));
  // What has just come up has not been looked at yet.
  await hook.does(passes(1_000));
  const decide = (...what: Parameters<ReturnType<typeof useReview>["decide"]>) =>
    hook.does(() => hook.now().decide(...what));
  return { table, say, hook, decide, shown: () => hook.now().current?.id ?? null };
}

beforeEach(() => {
  holdClock();
  newEvening();
  newer.says = {};
  delete opened["first"];
});
afterEach(() => void vi.useRealTimers());

describe("one answer after another (FR-324, FR-325)", () => {
  it("sends the decision and has the next one there without reading the queue again", async () => {
    const { hook, decide, shown, say } = await queue("1", "2", "3");
    expect(hook.now()).toMatchObject({ waiting: 3, verdict: null });
    await decide("approve");
    expect(server.sent(DECIDED)[0]).toMatchObject({
      path: "/v1/operator/events/event/submissions/1/review",
      body: { decision: "approve" },
    });
    await hook.does(passes(WORN));
    expect(shown()).toBe("2");
    expect(server.sent(LIST)).toHaveLength(1);

    await hook.does(passes(1_000));
    await decide("reject", " Too dark ");
    expect(server.sent(DECIDED)[1]?.body).toEqual({ decision: "reject", reason: "Too dark" });
    await hook.does(passes(WORN));
    expect(shown()).toBe("3");
    expect(say).not.toHaveBeenCalled();
    await hook.leaves();
  });

  it("names a usual reason by its key where the server keeps it, and never words of the operator's own", async () => {
    const usual = MESSAGES["crew.rejectUnclear"].ar;
    const sends = async (says: object) => {
      newer.says = says;
      server.asked.length = 0;
      const { hook, decide } = await queue("1", "2");
      await decide("reject", usual);
      await hook.does(passes(WORN));
      await hook.does(passes(1_000));
      await decide("reject", "The lantern is not lit");
      await hook.leaves();
      return server.sent(DECIDED).map(({ body }) => body);
    };
    const own = { decision: "reject", reason: "The lantern is not lit" };
    expect(await sends({ resubmit: true, reasonKey: null })).toEqual([
      { decision: "reject", reason: usual, reasonKey: "unclear" },
      own,
    ]);
    expect(await sends({})).toEqual([{ decision: "reject", reason: usual }, own]);
  });

  it("says what became of an answer on that very answer, then changes answer, count and word in one step", async () => {
    const { hook, decide, shown } = await queue("1", "2", "3");
    await decide("approve");
    expect(shown()).toBe("1");
    expect(hook.now()).toMatchObject({ waiting: 3, verdict: { what: "approve" }, busy: null });
    await hook.does(passes(WORN - 1));
    expect(shown()).toBe("1");
    await hook.does(passes(1));
    expect(shown()).toBe("2");
    expect(hook.now()).toMatchObject({ waiting: 2, verdict: null });
    await hook.leaves();
  });

  it("takes no second decision while the first one is said, nor in the moment the next answer comes up", async () => {
    const { hook, decide, shown } = await queue("1", "2");
    await decide("approve");
    await decide("reject", "Too dark");
    await hook.does(passes(WORN));
    await decide("approve");
    expect(server.sent(DECIDED)).toHaveLength(1);
    expect(shown()).toBe("2");
    await hook.does(passes(400));
    await decide("approve");
    expect(server.sent(DECIDED)).toHaveLength(2);
    await hook.leaves();
  });

  it("does nothing more once the page is left", async () => {
    const { hook, decide } = await queue("1", "2");
    await hook.does(passes(4 * 60_000));
    await decide("approve");
    await hook.leaves();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(server.sent(LIST)).toHaveLength(1);
  });

  it("starts with the one the Inbox opened", async () => {
    opened["first"] = "2";
    const { hook, shown } = await queue("1", "2", "3");
    expect(shown()).toBe("2");
    await hook.leaves();
  });
});

describe("a decision that did not come through", () => {
  it("stays with the same answer when nobody replied, and is sent again under the same key", async () => {
    const { table, hook, decide, shown, say } = await queue("1", "2");
    table.decided = NOBODY_ANSWERS;
    await decide("approve");
    expect(shown()).toBe("1");
    expect(say).toHaveBeenCalledWith({ look: "lost", word: "crew.notSaved" });
    table.decided = answered({ status: "approved" });
    await decide("approve");
    await hook.does(passes(WORN));
    expect(shown()).toBe("2");
    const [first, second] = keysOf(server.sent(DECIDED));
    expect(second).toBe(first);
    await hook.leaves();
  });

  it("goes on when somebody else was faster, and says who decided in the server's words", async () => {
    const { table, hook, decide, shown, say } = await queue("1", "2");
    const words = { ar: "سبقك زميل", en: "Already reviewed" };
    table.decided = refused(409, "already_reviewed", {}, words);
    await decide("approve");
    expect(shown()).toBe("1");
    expect(hook.now().verdict).toEqual({ what: "gone", words: "Already reviewed" });
    // Long enough to be read.
    await hook.does(passes(WORN));
    expect(shown()).toBe("1");
    await hook.does(passes(1_100));
    expect(shown()).toBe("2");
    expect(say).not.toHaveBeenCalled();
    await hook.leaves();
  });

  it("lets go of one it may no longer decide once the queue does not list it", async () => {
    const { table, hook, decide, shown, say } = await queue("1", "2");
    table.decided = refused(403, "outside_station", {}, { ar: "لا", en: "Not your quest" });
    table.waits = ["2"];
    await decide("approve");
    expect(say).toHaveBeenCalledWith({ look: "red", word: "Not your quest" });
    expect(shown()).toBe("2");
    await hook.leaves();
  });

  it("leaves operator mode with someone who does not work here any more (FR-905)", async () => {
    const { table, hook, decide } = await queue("1");
    table.decided = refused(403, "not_operator");
    await decide("approve");
    expect(mode.removed).toHaveBeenCalled();
    await hook.leaves();
  });
});

describe("a long evening", () => {
  it("reads the queue again before the links of its photos run out", async () => {
    const { hook, decide } = await queue("1", "2", "3");
    await hook.does(passes(4 * 60_000));
    await decide("approve");
    await hook.does(passes(WORN));
    expect(server.sent(LIST)).toHaveLength(2);
    await hook.leaves();
  });

  it("never brings back what was decided here, however late the queue answers", async () => {
    const { table, hook, decide, shown } = await queue("1", "2");
    await hook.does(passes(5 * 60_000));
    // The server's list was made before the decision.
    table.waits = ["1", "2", "3"];
    await decide("approve");
    await hook.does(passes(WORN));
    expect(shown()).toBe("2");
    expect(hook.now().waiting).toBe(2);
    await hook.leaves();
  });
});
