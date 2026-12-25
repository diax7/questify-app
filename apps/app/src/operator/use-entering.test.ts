import { beforeEach, describe, expect, it } from "vitest";
import { place } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";

const { useEntering } = await import("#src/operator/use-entering.ts");

/** Operator mode is opened from a page of the player app, and the address changes a moment later, as the router does it. */
async function openedAt(path: string) {
  const hook = await runHook(() => useEntering("event"));
  place.path = path;
  await hook.draws();
  return hook;
}

beforeEach(() => {
  place.path = "/home";
});

describe("entering operator mode (FR-921)", () => {
  it("is entering at its Home, also while the address still names the page before", async () => {
    const hook = await runHook(() => useEntering("event"));
    expect(hook.now().current).toBe(true);
    place.path = "/operator/event";
    await hook.draws();
    expect(hook.now().current).toBe(true);
    await hook.leaves();
  });

  it("is not, once a page of its own was opened: the way back from it ends at Home", async () => {
    const hook = await openedAt("/operator/event/ticket/one");
    expect(hook.now().current).toBe(false);
    place.path = "/operator/event";
    await hook.draws();
    expect(hook.now().current).toBe(false);
    await hook.leaves();
  });

  it("does not mind the pages of another event", async () => {
    place.path = "/operator/another/ticket/one";
    const hook = await openedAt("/operator/event");
    expect(hook.now().current).toBe(true);
    await hook.leaves();
  });
});
