import { describe, expect, it, vi } from "vitest";
import type { PostResult } from "#src/lib/post-json.ts";
import { MOST_CALLS, settleGoals } from "#src/lib/settle-goals.ts";

const answer = (status: string): PostResult =>
  ({ ok: true, status: 200, body: { status, goals: 1, due: 2 } }) as PostResult;
const refusal = (code: string): PostResult =>
  ({ ok: false, status: 409, body: { code, message: { ar: "", en: "" } } }) as PostResult;

/** Answers in this order; the last one stays. */
const ways = (...answers: readonly PostResult[]) => {
  const left = [...answers];
  const send = vi.fn(async (_path: string) =>
    left.length > 1 ? (left.shift() as PostResult) : (left[0] as PostResult),
  );
  return { send, wait: vi.fn(async (_ms: number) => undefined) };
};

describe("settling the community goals before the results are confirmed", () => {
  it("calls until all is paid, and waits only while points are still being counted", async () => {
    const call = ways(answer("paying"), refusal("community_settling"), answer("paid"));
    expect(await settleGoals("/v1/e", call)).toEqual({ paid: true });
    expect(call.send).toHaveBeenCalledTimes(3);
    expect(call.send.mock.calls[0]).toEqual(["/v1/e/community/settle"]);
    expect(call.wait.mock.calls).toEqual([[5000]]);
  });

  it("stops at another refusal and at an answer it does not know, and gives it back", async () => {
    for (const other of [refusal("forbidden"), answer("other")]) {
      const call = ways(answer("paying"), other);
      expect(await settleGoals("/v1/e", call)).toEqual({ paid: false, refused: other });
      expect(call.send).toHaveBeenCalledTimes(2);
    }
  });

  it("does not go on for ever", async () => {
    const call = ways(answer("paying"));
    expect(await settleGoals("/v1/e", call)).toEqual({ paid: false });
    expect(call.send).toHaveBeenCalledTimes(MOST_CALLS);
  });
});
