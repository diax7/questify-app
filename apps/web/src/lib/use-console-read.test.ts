import { describe, expect, it } from "vitest";
import { afterRead, type ConsoleRead } from "#src/lib/use-console-read.ts";

const NOON = new Date("2026-12-24T09:00:00Z");
const LATER = new Date("2026-12-24T09:01:00Z");
const shown: ConsoleRead<number> = { kind: "ready", value: 4, at: NOON, late: false };

describe("what a console page shows after a read", () => {
  it("shows a new answer and when it came, whoever asked", () => {
    for (const quiet of [true, false]) {
      expect(afterRead({ ...shown, late: true }, 5, quiet, LATER)).toEqual({
        kind: "ready",
        value: 5,
        at: LATER,
        late: false,
      });
    }
  });

  it("keeps the last answer and its time when a newer one does not come, and marks it as late", () => {
    for (const quiet of [true, false]) {
      expect(afterRead(shown, undefined, quiet, LATER)).toEqual({ ...shown, late: true });
    }
  });

  it("says that a thing is gone when the person asked for it once more", () => {
    expect(afterRead(shown, undefined, false, LATER, true)).toEqual({ kind: "failed", gone: true });
  });

  it("has nothing to keep when the first read fails", () => {
    expect(afterRead<number>({ kind: "loading" }, undefined, true)).toEqual({ kind: "failed" });
    expect(afterRead<number>({ kind: "failed" }, undefined, true)).toEqual({ kind: "failed" });
  });

  it("tells a thing that is not there from a read that failed, and keeps the last answer of a quiet one", () => {
    expect(afterRead<number>({ kind: "loading" }, undefined, false, NOON, true)).toEqual({
      kind: "failed",
      gone: true,
    });
    expect(afterRead(shown, undefined, true, LATER, true)).toEqual({ ...shown, late: true });
  });

  it("takes an answer that counts as nothing for an answer", () => {
    expect(afterRead<number | null>({ kind: "loading" }, null, false, NOON)).toMatchObject({
      kind: "ready",
      value: null,
    });
  });
});
