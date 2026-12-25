import { describe, expect, it, vi } from "vitest";
import { signOutThen } from "#src/auth/sign-out.ts";

describe("a sign-out button", () => {
  it("goes on once nobody is signed in, and says nothing", async () => {
    const [next, sayFailed] = [vi.fn(), vi.fn()];
    await signOutThen({ signOut: async () => true, sayFailed, next });
    expect(next).toHaveBeenCalledOnce();
    expect(sayFailed).not.toHaveBeenCalled();
  });

  it("stays when it did not go through, says so, and goes on after another try that works", async () => {
    const answers = [false, false, true];
    const next = vi.fn();
    const tries: Array<() => void> = [];
    const signOut = async () => answers.shift() ?? false;
    await signOutThen({ signOut, sayFailed: (again) => tries.push(again), next });
    expect([tries.length, next.mock.calls.length]).toEqual([1, 0]);
    tries[0]?.();
    await vi.waitFor(() => expect(tries).toHaveLength(2));
    expect(next).not.toHaveBeenCalled();
    tries[1]?.();
    await vi.waitFor(() => expect(next).toHaveBeenCalledOnce());
    expect(tries).toHaveLength(2);
  });
});
