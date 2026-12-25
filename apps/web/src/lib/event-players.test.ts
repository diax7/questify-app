import { describe, expect, it } from "vitest";
import {
  banOf,
  isOutside,
  mayReceive,
  meantBy,
  nameTyped,
  playersPath,
  readPlayer,
  readPlayers,
  stillFitting,
} from "#src/lib/event-players.ts";

const PLAYER = {
  enrollmentId: "e1",
  username: "rakan",
  avatar: "owl",
  status: "active",
  score: 495,
  joinedAt: "2026-12-23T13:12:15.000Z",
  answers: [],
  openFlag: null,
  redeemPaused: false,
  rehearsal: false,
};

const people = (...names: readonly (string | null)[]) =>
  readPlayers({
    players: names.map((username, at) => ({ ...PLAYER, enrollmentId: `e${at}`, username })),
    nextCursor: null,
  })?.rows ?? [];
const names = (rows: readonly Readonly<{ username: string | null }>[]) =>
  rows.map(({ username }) => username);

describe("the event's list of people", () => {
  it("is read page by page, a person known by their enrollment", () => {
    const page = readPlayers({ players: [PLAYER], nextCursor: "next" });
    expect(page?.next).toBe("next");
    expect(page?.rows[0]).toMatchObject({ id: "e1", username: "rakan", score: 495 });
    expect(readPlayers({ players: [], nextCursor: null })).toEqual({
      rows: [],
      next: null,
      extra: null,
    });
  });

  it("takes an older API that says less", () => {
    const { answers: _answers, openFlag: _flag, redeemPaused: _paused, ...less } = PLAYER;
    const [row] = readPlayers({ players: [less], nextCursor: null })?.rows ?? [];
    expect(row).toMatchObject({ answers: [], openFlag: null, redeemPaused: false, frame: null });
  });

  it("hands on what each of them wears", () => {
    const worn = { ...PLAYER, avatar: "horse", frame: "frame-07" };
    expect(readPlayers({ players: [worn], nextCursor: null })?.rows[0]).toMatchObject({
      avatar: "horse",
      frame: "frame-07",
    });
  });

  it("keeps a deleted account as a person without a name, and an answer without its choice", () => {
    const answer = { fieldId: "f", kind: "text", label: { ar: null, en: "Team" }, value: "Blue" };
    const [row] =
      readPlayers({ players: [{ ...PLAYER, username: null, answers: [answer] }], nextCursor: null })
        ?.rows ?? [];
    expect(row?.username).toBeNull();
    expect(row?.answers).toEqual([{ ...answer, choice: null }]);
  });

  it("is the same person when they are read alone", () => {
    expect(readPlayer({ player: { ...PLAYER, enrollmentId: "e0" } })).toEqual(people("rakan")[0]);
    for (const body of [null, {}, { player: null }, { player: { ...PLAYER, status: "queen" } }]) {
      expect(readPlayer(body)).toBeUndefined();
    }
  });

  it("refuses another shape", () => {
    for (const body of [
      null,
      {},
      { players: "x" },
      { players: [{ ...PLAYER, status: "queen" }] },
      { players: [{ ...PLAYER, score: "495" }] },
      { players: [{ ...PLAYER, enrollmentId: 1 }] },
    ]) {
      expect(readPlayers(body)).toBeUndefined();
    }
  });
});

describe("finding one person by the start of their username", () => {
  it("keeps only those in sight who fit what is typed now", () => {
    const found = people("rakan", "rana", "Rayan", null);
    expect(names(stillFitting(found, "ra"))).toEqual(["rakan", "rana", "Rayan"]);
    expect(names(stillFitting(found, "RAN"))).toEqual(["rana"]);
    expect(stillFitting(found, "rasha")).toEqual([]);
  });

  it("means the only one found, or whoever is called exactly that, and nobody else", () => {
    expect(meantBy(people("rakan_7"), "rak")?.username).toBe("rakan_7");
    expect(meantBy(people("rakan_7", "Rakan"), "rakan")?.username).toBe("Rakan");
    expect(meantBy(people("rakan_7", "rakan_8"), "rakan")).toBeUndefined();
    expect(meantBy([], "rakan")).toBeUndefined();
  });
});

describe("what can be done with somebody of the event", () => {
  const STATUSES = ["pending", "active", "left", "removed", "banned", "declined"] as const;

  it("gives points while the event is live, and to a rehearsal account until it starts", () => {
    const player = { status: "active", rehearsal: false } as const;
    const trying = { status: "active", rehearsal: true } as const;
    for (const now of ["draft", "scheduled", "ended", "archived", undefined] as const) {
      expect(mayReceive(player, now)).toBe(false);
    }
    expect(mayReceive(player, "live")).toBe(true);
    expect(mayReceive(trying, "live")).toBe(false);
    expect(mayReceive(trying, "draft")).toBe(true);
    expect(mayReceive(trying, "scheduled")).toBe(true);
  });

  it("gives none to anybody who does not play", () => {
    for (const status of STATUSES.filter((one) => one !== "active")) {
      expect(mayReceive({ status, rehearsal: false }, "live")).toBe(false);
    }
  });

  it("bans who plays and lifts a ban; whoever is not in can only be let in", () => {
    const can = Object.fromEntries(STATUSES.map((status) => [status, banOf({ status })]));
    expect(can).toEqual({
      pending: null,
      active: "ban",
      left: null,
      removed: null,
      banned: "lift",
      declined: null,
    });
    expect(STATUSES.filter((status) => isOutside({ status }))).toEqual(["pending", "declined"]);
  });

  it("searches a name without its @ and the spaces around it, as long as a name can be", () => {
    expect(nameTyped("  @lan ")).toBe("lan");
    expect(nameTyped("a".repeat(40))).toHaveLength(30);
    expect(playersPath("/api", "")).toBe("/api/players");
    expect(playersPath("/api", "نجم&x")).toBe("/api/players?q=%D9%86%D8%AC%D9%85%26x");
  });

  it("asks for those with an open case, among all or among those found by name", () => {
    expect(playersPath("/api", "", true)).toBe("/api/players?status=flagged");
    expect(playersPath("/api", "lan", true)).toBe("/api/players?status=flagged&q=lan");
  });
});
