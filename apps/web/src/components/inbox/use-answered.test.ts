import { describe, expect, it } from "vitest";
import { actionId, afterGone, afterLost } from "#src/components/inbox/use-answered.ts";

describe("the request that follows an answered one", () => {
  it("is the next one, or the one before it when the last was answered", () => {
    expect(afterGone(["a", "b", "c"], "a")).toBe("b");
    expect(afterGone(["a", "b", "c"], "b")).toBe("c");
    expect(afterGone(["a", "b", "c"], "c")).toBe("b");
  });

  it("is nobody when it was the only one, or had already left the list", () => {
    expect(afterGone(["a"], "a")).toBeNull();
    expect(afterGone([], "a")).toBeNull();
    expect(afterGone(["b"], "a")).toBeNull();
  });

  it("keeps its place when somebody else had already dealt with the open one", () => {
    expect(afterLost(["a", "c", "d"], "b", ["a", "b", "c", "d"])).toBe("c");
    expect(afterLost(["a", "d"], "b", ["a", "b", "c", "d"])).toBe("d");
    expect(afterLost(["a"], "b", ["a", "b"])).toBe("a");
    expect(afterLost([], "b", ["a", "b"])).toBeNull();
  });

  it("goes by the list of now while the answered one is still in it", () => {
    expect(afterLost(["a", "b", "x"], "b", ["a", "b", "c"])).toBe("x");
  });

  it("is found by its own button's id", () => {
    expect(actionId("ticket-12")).toBe("act-ticket-12");
  });
});
