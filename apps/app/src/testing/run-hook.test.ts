import { useEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { runHook } from "#src/testing/run-hook.ts";

describe("runHook", () => {
  it("runs state and effects as React does, and cleans up when the screen leaves", async () => {
    const log = vi.fn();
    const hook = await runHook(() => {
      const [count, setCount] = useState(1);
      useEffect(() => {
        log("in", count);
        return () => log("out", count);
      }, [count]);
      return { count, more: () => setCount((now) => now + 1) };
    });
    expect(hook.now().count).toBe(1);
    await hook.does(() => hook.now().more());
    expect(hook.now().count).toBe(2);
    await hook.leaves();
    expect(log.mock.calls).toEqual([
      ["in", 1],
      ["out", 1],
      ["in", 2],
      ["out", 2],
    ]);
  });
});
