import { describe, expect, it, vi } from "vitest";
import { allOf, type Needed } from "#src/components/organizer/Awaited.tsx";

const NOON = new Date("2026-12-24T12:00:00Z");
const EARLIER = new Date("2026-12-24T11:40:00Z");

const readOf = (state: Needed["state"]) => ({ state, reload: vi.fn() });
const fresh = () => readOf({ kind: "ready", at: NOON, late: false });

describe("several reads a page waits for", () => {
  it("are there once the last of them is", () => {
    expect(allOf(fresh(), readOf({ kind: "loading" })).state).toEqual({ kind: "loading" });
    expect(allOf(fresh(), fresh()).state).toEqual({ kind: "ready" });
  });

  it("have failed when one of them has, and only that one is asked for again", () => {
    const [there, lost] = [fresh(), readOf({ kind: "failed" })];
    const both = allOf(there, lost);
    expect(both.state).toEqual({ kind: "failed" });
    both.reload();
    expect([there, lost].map(({ reload }) => reload.mock.calls.length)).toEqual([0, 1]);
  });

  it("are as old as the oldest that should be newer by now, and those are asked for again", () => {
    const reads = [
      fresh(),
      readOf({ kind: "ready", at: NOON, late: true }),
      readOf({ kind: "ready", at: EARLIER, late: true }),
    ];
    const all = allOf(...reads);
    expect(all.state).toEqual({ kind: "ready", at: EARLIER, late: true });
    all.reload();
    expect(reads.map(({ reload }) => reload.mock.calls.length)).toEqual([0, 1, 1]);
  });
});
