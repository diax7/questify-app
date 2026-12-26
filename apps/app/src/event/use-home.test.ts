import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { HOMES_KEY } from "#src/event/kept-homes.ts";
import { balanceOf, emptyPurses, noteBalance } from "#src/event/purse.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { holdClock, router, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";

type Asked = Parameters<Session["request"]>[0];

/** The server: what it says to each kind of call, and what it was asked. */
const server = vi.hoisted(() => ({ asked: [] as string[], says: {} as Record<string, unknown> }));
/** The phone: what it keeps, and how many payments were made over Home. */
const phone = vi.hoisted(() => ({ keeps: {} as Record<string, string>, paidCount: 0 }));

vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: async ({ path }: Asked) => {
        const kind = path.split("/").at(-1)!;
        server.asked.push(kind);
        return server.says[kind];
      },
    },
  },
  keyValueStore: {
    getItem: async (key: string) => phone.keeps[key] ?? null,
    setItem: async () => undefined,
    removeItem: async () => undefined,
  },
}));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ paidCount: phone.paidCount }),
}));
vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => ({ clockOffsetMs: 0 }) }));

const { useHome } = await import("#src/event/use-home.ts");

/** An event that is on for days, so no moment of its own reads Home again in these tests. */
const bodyOf = (standing: object, rankingOn = true, event: object = {}) => ({
  event: {
    id: "fair",
    name: { ar: "مهرجان", en: "Fair" },
    venue: { ar: null, en: "Hall 3" },
    startsAt: "2026-11-01T10:00:00.000Z",
    endsAt: "2026-11-09T10:00:00.000Z",
    timezone: "Asia/Riyadh",
    statusNow: "live",
    rehearsal: false,
    locationPrompt: false,
    ...event,
  },
  standing,
  upNext: null,
  shopWindow: null,
  goal: null,
  win: null,
  finale: null,
  rankingOn,
  streak: null,
  reviewDemo: false,
  photos: false,
  photoWall: false,
});
const home = (...body: Parameters<typeof bodyOf>): AuthedResult => answered(bodyOf(...body));
/** An answer of the server that comes when the test lets it. */
function onItsWay() {
  const door: { opens?: (answer: AuthedResult) => void } = {};
  const answer = new Promise<AuthedResult>((resolve) => {
    door.opens = resolve;
  });
  return { answer, comes: (value: AuthedResult) => door.opens?.(value) };
}
const ACTIVE = {
  status: "active",
  score: 25,
  balance: 20,
  pendingPoints: 0,
  questsDone: 1,
  questsTotal: 3,
};
const PLACES = answered({ rows: [], me: null, total: 0, today: false, names: null });
const BUSY = refused(429, "rate_limited");

const times = (kind: "home" | "ranking") => server.asked.filter((one) => one === kind).length;
const passes = (seconds: number) => () => vi.advanceTimersByTimeAsync(seconds * 1000);

beforeEach(() => {
  holdClock();
  vi.setSystemTime(new Date("2026-11-03T12:00:00.000Z"));
  screen.shown();
  server.asked.length = 0;
  server.says = { home: home(ACTIVE), ranking: PLACES };
  phone.keeps = {};
  phone.paidCount = 0;
  emptyPurses();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("useHome", () => {
  it("asks again by itself for a ranking it could not read, later each time, and never for the rest of Home", async () => {
    server.says["ranking"] = BUSY;
    const hook = await runHook(() => useHome("fair"));
    expect(hook.now().ranking).toEqual({ kind: "network" });
    const asked: number[] = [];
    for (const wait of [5, 15, 45, 600]) {
      await hook.does(passes(wait));
      asked.push(times("ranking"));
    }
    expect(asked).toEqual([2, 3, 4, 4]);
    expect(times("home")).toBe(1);
    // A look asks once more, and a ranking that comes stands there.
    server.says["ranking"] = PLACES;
    await hook.does(screen.covered);
    await hook.does(screen.shown);
    expect(hook.now().ranking?.kind).toBe("ranking");
    await hook.leaves();
  });

  it("does not ask while another screen covers Home", async () => {
    server.says["ranking"] = BUSY;
    const hook = await runHook(() => useHome("fair"));
    await hook.does(screen.covered);
    await hook.does(passes(600));
    expect(times("ranking")).toBe(1);
    await hook.leaves();
  });

  it("keeps the ranking that stands there when a later one cannot be read", async () => {
    const hook = await runHook(() => useHome("fair"));
    server.says["ranking"] = BUSY;
    await hook.does(hook.now().again);
    await hook.does(passes(600));
    expect(hook.now().ranking?.kind).toBe("ranking");
    expect(times("ranking")).toBe(2);
    await hook.leaves();
  });

  it("asks nothing about a ranking the organizer switched off", async () => {
    server.says["home"] = home(ACTIVE, false);
    const hook = await runHook(() => useHome("fair"));
    expect(hook.now().ranking).toEqual({ kind: "off" });
    expect(times("ranking")).toBe(0);
    await hook.leaves();
  });

  it("asks at the opening until the server has opened the event, also when it is too busy to answer", async () => {
    const opens = { startsAt: "2026-11-03T12:01:00.000Z" };
    server.says["home"] = home(ACTIVE, true, { ...opens, statusNow: "scheduled" });
    const hook = await runHook(() => useHome("fair"));
    server.says["home"] = BUSY;
    await hook.does(passes(62));
    expect(times("home")).toBe(2);
    expect(hook.now().state).toMatchObject({ home: { event: { statusNow: "scheduled" } } });
    server.says["home"] = home(ACTIVE, true, { ...opens, statusNow: "live" });
    await hook.does(passes(31));
    expect(hook.now().state).toMatchObject({ home: { event: { statusNow: "live" } } });
    await hook.does(passes(600));
    expect(times("home")).toBe(3);
    await hook.leaves();
  });

  it("keeps the newer answer when an older one comes after it", async () => {
    const hook = await runHook(() => useHome("fair"));
    const older = onItsWay();
    server.says["home"] = older.answer;
    const slow = hook.now().again();
    server.says["home"] = home({ ...ACTIVE, score: 40 });
    phone.paidCount = 1;
    await hook.draws();
    expect(hook.now().state).toMatchObject({ home: { standing: { score: 40 } } });
    await hook.does(async () => {
      older.comes(home(ACTIVE));
      await slow;
    });
    expect(hook.now().state).toMatchObject({ home: { standing: { score: 40 } } });
    await hook.leaves();
  });

  it("says that a rehearsal has ended also when the app was closed meanwhile (T-211)", async () => {
    const body = bodyOf(ACTIVE, true, { rehearsal: true });
    phone.keeps[HOMES_KEY] = JSON.stringify({ fair: { at: Date.now(), body } });
    const gone = onItsWay();
    server.says["home"] = gone.answer;
    const hook = await runHook(() => useHome("fair"));
    await hook.does(() => gone.comes(refused(403, "not_enrolled")));
    expect(router.replace).toHaveBeenLastCalledWith({
      pathname: "/home",
      params: { notice: "rehearsalEnded" },
    });
    await hook.leaves();
  });

  it("reads Home again every 15 seconds only while a request waits for the organizer", async () => {
    server.says["home"] = home({ status: "pending", waitlisted: false });
    const hook = await runHook(() => useHome("fair"));
    await hook.does(passes(30));
    expect(times("home")).toBe(3);
    server.says["home"] = home(ACTIVE);
    await hook.does(passes(15));
    expect(hook.now().state).toMatchObject({ home: { standing: { status: "active" } } });
    await hook.does(passes(600));
    expect(times("home")).toBe(4);
    await hook.leaves();
  });

  it("fills the purse of every tab: what the phone kept at once, then what the server says, also when Home was left before that", async () => {
    phone.keeps[HOMES_KEY] = JSON.stringify({ fair: { at: 1, body: bodyOf(ACTIVE) } });
    const slow = onItsWay();
    server.says["home"] = slow.answer;
    const hook = await runHook(() => useHome("fair"));
    expect(balanceOf("fair")).toBe(20);
    await hook.does(screen.covered);
    await hook.does(() => slow.comes(home({ ...ACTIVE, balance: 50 })));
    expect(balanceOf("fair")).toBe(50);
    // A quest paid on another tab. Looking at Home again brings the server's number and never the one that stood here.
    noteBalance("fair", 90);
    server.says["home"] = BUSY;
    await hook.does(screen.shown);
    expect(balanceOf("fair")).toBe(90);
    await hook.leaves();
  });

  it("shows no purse once the shop has closed, and none for a player who is not in", async () => {
    server.says["home"] = home({ status: "pending", waitlisted: false });
    const hook = await runHook(() => useHome("fair"));
    expect(balanceOf("fair")).toBeNull();
    noteBalance("fair", 90);
    const closed = { state: "closed", closesAt: null, deskEndsAt: null };
    server.says["home"] = answered({ ...bodyOf(ACTIVE), shopWindow: closed });
    await hook.does(hook.now().again);
    expect(balanceOf("fair")).toBeNull();
    await hook.leaves();
  });
});
