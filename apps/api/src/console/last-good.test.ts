import { describe, expect, it, vi } from "vitest";
import { lastGood } from "#src/console/last-good";

const KEEP = 1000;

/** A keeper with a clock of its own, and a read the test ends when it likes. */
function setup(limits: Readonly<{ firstMs?: number; goodForMs?: number }> = {}) {
  let time = 5000;
  const part = lastGood<string>({
    keepMs: KEEP,
    waitMs: 5,
    firstMs: 60_000,
    now: () => time,
    ...limits,
  });
  const failed = vi.fn();
  const load = vi.fn<() => Promise<string>>();
  return {
    failed,
    load,
    ask: () => part(load, failed),
    pass: (ms: number) => {
      time += ms;
    },
    /** The next read takes until the returned object ends it. */
    slow: () => {
      let end: Readonly<{ resolve: (value: string) => void; reject: (error: Error) => void }>;
      const promise = new Promise<string>((resolve, reject) => {
        end = { resolve, reject };
      });
      load.mockReturnValueOnce(promise);
      return end!;
    },
  };
}

describe("the last good value", () => {
  it("is read once for everybody who asks meanwhile, and again when it is old", async () => {
    const { ask, load, pass } = setup();
    load.mockResolvedValueOnce("one").mockResolvedValueOnce("two");
    const one = { at: 5000, value: "one" };
    expect(await Promise.all([ask(), ask()])).toEqual([one, one]);
    pass(KEEP - 1);
    expect(await ask()).toEqual(one);
    expect(load).toHaveBeenCalledTimes(1);
    pass(1);
    expect(await ask()).toEqual({ at: 5000 + KEEP, value: "two" });
  });

  it("is answered with its own time while a slow read is on its way, and then the new one", async () => {
    const { ask, failed, load, pass, slow } = setup();
    load.mockResolvedValueOnce("one");
    await ask();
    pass(KEEP);
    const read = slow();
    expect(await ask()).toEqual({ at: 5000, value: "one" });
    expect(await ask()).toEqual({ at: 5000, value: "one" });
    expect(load).toHaveBeenCalledTimes(2);
    read.resolve("two");
    expect(await ask()).toEqual({ at: 5000 + KEEP, value: "two" });
    expect(failed).not.toHaveBeenCalled();
  });

  it("is answered when a read fails, which is told once, and the next to ask tries again", async () => {
    const { ask, failed, load, pass } = setup();
    const fault = new Error("no answer");
    load.mockResolvedValueOnce("one").mockRejectedValueOnce(fault).mockResolvedValueOnce("two");
    await ask();
    pass(KEEP);
    expect(await Promise.all([ask(), ask()])).toEqual([
      { at: 5000, value: "one" },
      { at: 5000, value: "one" },
    ]);
    expect(failed.mock.calls).toEqual([[fault]]);
    expect(await ask()).toEqual({ at: 5000 + KEEP, value: "two" });
  });

  it("is waited for until the first read ends, and nothing when that failed", async () => {
    const { ask, failed, slow } = setup();
    const [broken, late] = [slow(), slow()];
    const first = ask();
    setTimeout(() => broken.reject(new Error("no answer")), 30);
    expect(await first).toBeUndefined();
    expect(failed).toHaveBeenCalledTimes(1);
    const second = ask();
    setTimeout(() => late.resolve("late"), 30);
    expect(await second).toEqual({ at: 5000, value: "late" });
  });

  it("is none yet when its first read takes longer than a page can wait, and comes to the next to ask", async () => {
    const { ask, failed, load, slow } = setup({ firstMs: 5 });
    const read = slow();
    expect(await Promise.all([ask(), ask()])).toEqual([undefined, undefined]);
    read.resolve("one");
    expect(await ask()).toEqual({ at: 5000, value: "one" });
    expect(load).toHaveBeenCalledTimes(1);
    expect(failed).not.toHaveBeenCalled();
  });

  it("is given only as long as it is good for: then a failed read leaves none, and the next is waited for like a first one", async () => {
    const { ask, failed, load, pass, slow } = setup({ goodForMs: 3 * KEEP });
    const fault = new Error("no answer");
    load.mockResolvedValueOnce("one").mockRejectedValueOnce(fault).mockRejectedValueOnce(fault);
    await ask();
    pass(3 * KEEP - 1);
    expect(await ask()).toEqual({ at: 5000, value: "one" });
    pass(1);
    expect(await ask()).toBeUndefined();
    expect(failed.mock.calls).toEqual([[fault], [fault]]);
    const read = slow();
    const next = ask();
    setTimeout(() => read.resolve("two"), 30);
    expect(await next).toEqual({ at: 5000 + 3 * KEEP, value: "two" });
  });

  it("is not given from hours ago while a slow read is on its way", async () => {
    const { ask, load, pass, slow } = setup({ firstMs: 5, goodForMs: 2 * KEEP });
    load.mockResolvedValueOnce("one");
    await ask();
    pass(12 * 3_600_000);
    const read = slow();
    expect(await ask()).toBeUndefined();
    read.resolve("two");
    expect(await ask()).toEqual({ at: 5000 + 12 * 3_600_000, value: "two" });
  });

  it("tries again after a read that failed before it could wait", async () => {
    const { ask, failed, load } = setup();
    load
      .mockImplementationOnce(() => {
        throw new Error("at once");
      })
      .mockResolvedValueOnce("one");
    expect(await ask()).toBeUndefined();
    expect(failed).toHaveBeenCalledTimes(1);
    expect(await ask()).toEqual({ at: 5000, value: "one" });
  });
});
