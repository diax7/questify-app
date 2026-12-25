import { holdClock, router, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ranking, RankingAnswer, RankingScope } from "#src/event/home-api.ts";
import { useRanking } from "#src/climb/use-ranking.ts";

const server = vi.hoisted(() => ({
  read: vi.fn<(session: unknown, event: string, scope: string) => Promise<unknown>>(),
  forget: vi.fn<(store: unknown, event: string) => Promise<void>>(async () => undefined),
}));
vi.mock("#src/api/app-session.ts", () => ({ api: { session: {} }, keyValueStore: {} }));
vi.mock("#src/api/reach.ts", () => ({ reach: { onReturn: () => () => undefined } }));
vi.mock("#src/event/home-api.ts", () => ({ fetchRanking: server.read }));
vi.mock("#src/event/launch.ts", () => ({ forget: server.forget }));

const list = (total: number, today = true): Ranking => ({
  rows: [],
  me: null,
  total,
  today,
  scores: true,
  names: "username",
});
const good = (total: number, today?: boolean): RankingAnswer => ({
  kind: "ranking",
  ranking: list(total, today),
});

/** The server says this from now on, for either list. */
const says = (event: RankingAnswer, today: RankingAnswer = event) =>
  server.read.mockImplementation(async (_session, _event, scope) =>
    (scope as RankingScope) === "today" ? today : event,
  );

const open = async () => {
  const hook = await runHook(() => useRanking("fair"));
  await hook.draws();
  return hook;
};

beforeEach(() => {
  holdClock();
  screen.shown();
  screen.back();
  server.read.mockReset();
  server.forget.mockClear();
  router.replace.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("the ranking of an event", () => {
  it("has nothing at first, then the list", async () => {
    let answer: ((given: RankingAnswer) => void) | undefined;
    server.read.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const hook = await runHook(() => useRanking("fair"));
    expect(hook.now()).toMatchObject({ ranking: null, off: false, failed: false });
    await hook.does(() => answer?.(good(28)));
    expect(hook.now().ranking?.total).toBe(28);
    await hook.leaves();
  });

  it("keeps the last good list whatever goes wrong afterwards", async () => {
    says(good(28));
    const hook = await open();
    says({ kind: "network" });
    await hook.does(() => hook.now().again());
    expect(hook.now().ranking?.total).toBe(28);
    await hook.leaves();
  });

  it("reads again every 15 seconds while somebody looks at it, and only then", async () => {
    says(good(28));
    const hook = await open();
    const before = server.read.mock.calls.length;
    await hook.does(() => vi.advanceTimersByTimeAsync(45_000));
    expect(server.read.mock.calls.length - before).toBe(3);
    await hook.does(() => screen.covered());
    const covered = server.read.mock.calls.length;
    await hook.does(() => vi.advanceTimersByTimeAsync(45_000));
    expect(server.read.mock.calls.length).toBe(covered);
    await hook.leaves();
  });

  it("asks again by itself when there is nothing to show yet: soon, then every 15 seconds", async () => {
    says({ kind: "network" });
    const hook = await open();
    expect(hook.now()).toMatchObject({ failed: true, ranking: null });
    const before = server.read.mock.calls.length;
    await hook.does(() => vi.advanceTimersByTimeAsync(4_900));
    expect(server.read.mock.calls.length).toBe(before);
    await hook.does(() => vi.advanceTimersByTimeAsync(200));
    expect(server.read.mock.calls.length - before).toBe(1);
    await hook.does(() => vi.advanceTimersByTimeAsync(9_000));
    expect(server.read.mock.calls.length - before).toBe(1);
    says(good(28));
    await hook.does(() => vi.advanceTimersByTimeAsync(1_000));
    expect(hook.now()).toMatchObject({ failed: false, ranking: { total: 28 } });
    await hook.leaves();
  });

  it("does not ask again for a page nobody looks at", async () => {
    says({ kind: "network" });
    const hook = await open();
    const before = server.read.mock.calls.length;
    await hook.does(() => screen.covered());
    await hook.does(() => vi.advanceTimersByTimeAsync(45_000));
    expect(server.read.mock.calls.length).toBe(before);
    await hook.leaves();
  });

  it("changes to today's list, and drops the answer for the other one that comes too late", async () => {
    says(good(28), good(5));
    const hook = await open();
    let late: ((given: RankingAnswer) => void) | undefined;
    server.read.mockReturnValueOnce(new Promise((resolve) => (late = resolve)));
    await hook.does(() => void hook.now().again());
    await hook.does(() => hook.now().choose("today"));
    await hook.does(() => late?.(good(99)));
    expect(hook.now()).toMatchObject({ scope: "today", ranking: { total: 5 } });
    await hook.does(() => hook.now().choose("event"));
    expect(hook.now().ranking?.total).toBe(28);
    await hook.leaves();
  });

  it("keeps the newest answer when an older one of the same list comes after it", async () => {
    says(good(28), good(5));
    const hook = await open();
    let late: ((given: RankingAnswer) => void) | undefined;
    server.read.mockReturnValueOnce(new Promise((resolve) => (late = resolve)));
    await hook.does(() => void hook.now().again());
    await hook.does(() => hook.now().choose("today"));
    says(good(30), good(5));
    await hook.does(() => hook.now().choose("event"));
    expect(hook.now().ranking?.total).toBe(30);
    await hook.does(() => late?.(good(29)));
    expect(hook.now().ranking?.total).toBe(30);
    await hook.leaves();
  });

  it("says of each list by itself that it could not be read", async () => {
    says(good(28), { kind: "network" });
    const hook = await open();
    await hook.does(() => hook.now().choose("today"));
    expect(hook.now()).toMatchObject({ failed: true, ranking: null });
    // Before the whole event is read again its last list is here, and nothing is wrong with it.
    server.read.mockReturnValue(new Promise(() => undefined));
    await hook.does(() => hook.now().choose("event"));
    expect(hook.now()).toMatchObject({ failed: false, ranking: { total: 28 } });
    await hook.leaves();
  });

  it("does not ask while the app is out of sight, and at once when it is back", async () => {
    says(good(28));
    const hook = await open();
    await hook.does(() => screen.away());
    const before = server.read.mock.calls.length;
    await hook.does(() => vi.advanceTimersByTimeAsync(45_000));
    expect(server.read.mock.calls.length).toBe(before);
    await hook.does(() => screen.back());
    expect(server.read.mock.calls.length).toBe(before + 1);
    await hook.leaves();
  });

  it("goes back to the whole event when today's list is no longer offered", async () => {
    says(good(28), { kind: "today_off" });
    const hook = await open();
    expect(hook.now().today).toBe(true);
    says(good(29, false), { kind: "today_off" } as RankingAnswer);
    await hook.does(() => hook.now().choose("today"));
    expect(hook.now()).toMatchObject({ scope: "event", today: false, ranking: { total: 29 } });
    await hook.leaves();
  });

  it("says when the organizer hid it, and shows it again when it is back", async () => {
    says({ kind: "off" } as RankingAnswer);
    const hook = await open();
    expect(hook.now().off).toBe(true);
    says(good(28));
    await hook.does(() => hook.now().again());
    expect(hook.now()).toMatchObject({ off: false, ranking: { total: 28 } });
    await hook.leaves();
  });

  it("leaves an event that is gone and forgets it, once", async () => {
    says({ kind: "gone" } as RankingAnswer);
    const hook = await open();
    await hook.does(() => vi.advanceTimersByTimeAsync(45_000));
    expect(server.forget).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith("/home");
    await hook.leaves();
  });
});
