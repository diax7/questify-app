import { NOBODY_ANSWERS, newPhone, player, server, sync } from "#src/testing/outside.ts";
import { answered } from "#src/testing/answers.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { holdClock, screen } from "#src/testing/screen.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import type { LevelUp, QuestifyLevel } from "#src/questify/level.ts";

const { useEnding, useOwnDaily } = await import("#src/daily/use-daily.ts");

const DAILY = "/v1/me/daily";
/** What the server says on this day: its word, still to be played. */
const gamesOf = (day: string) =>
  answered({
    challenge: null,
    word: {
      period: { startsOn: day, endsOn: day },
      length: 5,
      languages: ["en"],
      words: [{ language: "en", id: 9 }],
      play: null,
    },
  });

beforeEach(() => {
  newPhone();
  player.has();
  holdClock();
  vi.setSystemTime(new Date("2026-12-24T20:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

async function page() {
  const read = await runHook(useOwnDaily);
  return { ...read, day: () => read.now().daily?.word?.period.startsOn };
}

describe("the two games of a day", () => {
  it("are today's when the app comes back the next morning", async () => {
    server.says[DAILY] = gamesOf("2026-12-24");
    const read = await page();
    server.says[DAILY] = gamesOf("2026-12-25");
    await read.does(screen.away);
    expect(read.day()).toBe("2026-12-24");
    await read.does(screen.back);
    expect(read.day()).toBe("2026-12-25");
    await read.leaves();
  });

  it("are read again on a pull", async () => {
    server.says[DAILY] = gamesOf("2026-12-24");
    const read = await page();
    await read.does(() => read.now().pull());
    expect(server.times(DAILY)).toBe(2);
    expect(read.now().pulling).toBe(false);
    await read.leaves();
  });

  it("change by themselves at 04:00 in Riyadh, and are asked for only once", async () => {
    vi.setSystemTime(new Date("2026-12-25T00:59:45Z"));
    server.says[DAILY] = gamesOf("2026-12-24");
    const read = await page();
    expect(server.times(DAILY)).toBe(1);
    // A server whose own clock is a little behind still has the last ones.
    await read.does(() => vi.advanceTimersByTime(30_000));
    expect(server.times(DAILY)).toBe(2);
    await read.does(() => vi.advanceTimersByTime(300_000));
    expect(server.times(DAILY)).toBe(2);
    await read.leaves();
  });

  it("stay on the page when they cannot be read again", async () => {
    server.says[DAILY] = gamesOf("2026-12-24");
    const read = await page();
    server.says[DAILY] = NOBODY_ANSWERS;
    await read.does(screen.back);
    expect(read.now().failed).toBe(true);
    expect(read.day()).toBe("2026-12-24");
    await read.leaves();
  });

  it("keep a move that was made while they were read again", async () => {
    server.says[DAILY] = gamesOf("2026-12-24");
    const read = await page();
    let arrive: ((answer: AuthedResult) => void) | undefined;
    server.says[DAILY] = () => new Promise((done) => (arrive = done));
    await read.does(screen.back);
    await read.does(() => read.now().update((games) => ({ ...games, word: null })));
    await read.does(() => arrive?.(gamesOf("2026-12-24")));
    expect(read.now().daily).toEqual({ challenge: null, word: null });
    await read.leaves();
  });
});

const levelWith = (xp: number) => ({ level: 4, xp, nextLevelAt: 2000 }) as unknown as QuestifyLevel;
const REACHED = { level: 5 } as unknown as LevelUp;

/** A page with a game on it, which `turns` changes. */
async function ending() {
  player.has({ questify: levelWith(100) });
  const now = { game: "2026-12-24", over: false, levelUp: null as LevelUp | null };
  const end = await runHook(() => useEnding(now.game, now.over, now.levelUp));
  const turns = async (next: Partial<typeof now>) => {
    Object.assign(now, next);
    await end.draws();
  };
  const earns = (xp: number) => end.does(() => player.has({ questify: levelWith(xp) }));
  return { ...end, turns, earns, lands: () => end.does(() => end.now().land()) };
}

describe("the end of a game", () => {
  it("is each game's own: the level waits for the XP of the next one as well", async () => {
    const end = await ending();
    await end.turns({ over: true });
    await end.earns(140);
    expect(end.now()).toMatchObject({ fresh: true, landed: false, level: { xp: 100 } });
    await end.lands();
    expect(end.now()).toMatchObject({ landed: true, level: { xp: 140 } });
    await end.turns({ game: "2026-12-25", over: false });
    await end.turns({ over: true });
    await end.earns(190);
    expect(end.now()).toMatchObject({ fresh: true, landed: false, level: { xp: 140 } });
    await end.leaves();
  });

  it("is not played for a game that was over when it came", async () => {
    const end = await ending();
    await end.turns({ over: true });
    await end.lands();
    await end.turns({ game: "2026-12-25", over: true });
    expect(end.now()).toMatchObject({ fresh: false, landed: false, level: { xp: 100 } });
    await end.leaves();
  });

  it("shows a level reached once the XP has landed, or when the next game comes first", async () => {
    const end = await ending();
    await end.turns({ over: true, levelUp: REACHED });
    await end.does(() => vi.advanceTimersByTime(5_000));
    expect(sync.celebrate).not.toHaveBeenCalled();
    await end.turns({ game: "2026-12-25", over: false });
    expect(sync.celebrate).toHaveBeenCalledExactlyOnceWith(REACHED);
    const next = { ...REACHED };
    await end.turns({ over: true, levelUp: next });
    await end.lands();
    await end.does(() => vi.advanceTimersByTime(5_000));
    expect(sync.celebrate).toHaveBeenLastCalledWith(next);
    await end.leaves();
    expect(sync.celebrate).toHaveBeenCalledTimes(2);
  });
});
