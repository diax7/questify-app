import { describe, expect, it, vi } from "vitest";
import { oneAtATime } from "#src/api/one-at-a-time.ts";

describe("oneAtATime", () => {
  it("gives everybody the call that is on its way, and starts a new one after it", async () => {
    const call = vi.fn(async () => undefined);
    const again = oneAtATime(call);
    const [first, second] = [again(), again()];
    expect(second).toBe(first);
    await first;
    expect(call).toHaveBeenCalledTimes(1);
    await again();
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("ends after a call that fails or breaks", async () => {
    const call = vi.fn<() => unknown>().mockRejectedValueOnce(new Error("lost"));
    call.mockImplementationOnce(() => {
      throw new Error("broke");
    });
    const again = oneAtATime(call);
    await expect(again()).resolves.toBeUndefined();
    await expect(again()).resolves.toBeUndefined();
    await again();
    expect(call).toHaveBeenCalledTimes(3);
  });

  it("cannot be started again by what it does itself", async () => {
    const again = oneAtATime(() => void again());
    await expect(again()).resolves.toBeUndefined();
  });
});
