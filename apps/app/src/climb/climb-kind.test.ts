import { describe, expect, it } from "vitest";
import { climbKind } from "#src/climb/climb-kind.ts";
import type { Ranking } from "#src/event/home-api.ts";

const list = (rows: number): Ranking => ({
  rows: Array.from({ length: rows }, (_, index) => ({
    rank: index + 1,
    username: `player${index}`,
    fullName: null,
    avatar: "fox",
    score: 10,
    isMe: false,
    hidden: false,
  })),
  me: null,
  total: rows,
  today: false,
  scores: true,
  names: "username",
});
const read = (given: Partial<Parameters<typeof climbKind>[0]>) => ({
  ranking: null,
  off: false,
  failed: false,
  ...given,
});
const known = { lost: false, ready: true, results: "shown" } as const;

describe("climbKind", () => {
  it("shows the players once they and all it needs to place them are there, and waits until then", () => {
    expect(climbKind(read({}), known)).toBe("waiting");
    expect(climbKind(read({ ranking: list(3) }), { ...known, ready: false })).toBe("waiting");
    expect(climbKind(read({ ranking: list(3) }), known)).toBe("players");
  });

  it("keeps showing the players when a later read fails or the connection goes", () => {
    const stays = read({ ranking: list(3), failed: true });
    expect(climbKind(stays, { ...known, lost: true })).toBe("players");
  });

  it("says at once that a first read has nothing to wait for without a connection", () => {
    expect(climbKind(read({}), { ...known, lost: true })).toBe("failed");
    expect(climbKind(read({ failed: true }), known)).toBe("failed");
  });

  it("hides the players when the organizer hides the ranking, even those already there", () => {
    expect(climbKind(read({ ranking: list(3), off: true }), known)).toBe("off");
  });

  it("keeps the places back until the results are out, whatever has been read", () => {
    const there = read({ ranking: list(3) });
    expect(climbKind(there, { ...known, results: "soon" })).toBe("soon");
    expect(climbKind(there, { ...known, results: "unknown" })).toBe("waiting");
    expect(climbKind(there, { ...known, results: "failed" })).toBe("failed");
    expect(climbKind(read({ off: true }), { ...known, results: "soon" })).toBe("off");
  });

  it("knows a ranking nobody is in yet", () => {
    expect(climbKind(read({ ranking: list(0) }), known)).toBe("empty");
  });
});
