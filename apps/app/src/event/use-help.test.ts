import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { HOMES_KEY } from "#src/event/kept-homes.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";

type Asked = Parameters<Session["request"]>[0];

/** The server: what it says to each kind of call, and what it was told. The phone: what it keeps. */
const world = vi.hoisted(() => ({
  says: {} as Record<string, unknown>,
  seen: [] as unknown[],
  keeps: {} as Record<string, string>,
  helpOn: true,
}));
vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: async ({ path, body }: Asked) => {
        const kind = path.split("/").at(-1)!;
        if (kind === "seen") world.seen.push(body);
        return world.says[kind] ?? { kind: "network" };
      },
    },
  },
  keyValueStore: { getItem: async (key: string) => world.keeps[key] ?? null },
}));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ eventId: "fair", helpOn: world.helpOn }),
}));

const { useHelp } = await import("#src/event/use-help.ts");

const homeOf = (event: object = {}, unread = 0) => ({
  help: { unread },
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
  standing: {
    status: "active",
    score: 25,
    balance: 20,
    pendingPoints: 0,
    questsDone: 1,
    questsTotal: 3,
  },
  upNext: null,
  shopWindow: null,
  goal: null,
  win: null,
  finale: null,
  rankingOn: true,
  streak: null,
  reviewDemo: false,
  photos: true,
  photoWall: false,
});
const LONG_OVER = { statusNow: "ended", endsAt: "2026-09-01T10:00:00.000Z" };
const keeps = (home: object) => {
  world.keeps[HOMES_KEY] = JSON.stringify({ fair: { at: 1, body: home } });
};
const requests = (...unread: readonly boolean[]) =>
  answered({
    tickets: unread.map((waits, index) => ({
      id: `r${index + 1}`,
      kind: "question",
      quest: null,
      text: "Where is the gate?",
      status: "closed",
      outcome: "answered",
      reply: "By the palms",
      createdAt: "2026-11-02T09:00:00.000Z",
      unread: waits,
    })),
  });
/** An answer that does not come. */
const onItsWay = new Promise<AuthedResult>(() => undefined);

beforeEach(() => {
  holdClock();
  vi.setSystemTime(new Date("2026-11-03T12:00:00.000Z"));
  screen.shown();
  Object.assign(world, { seen: [], keeps: {}, helpOn: true });
  world.says = { home: answered(homeOf()), mine: requests() };
});
afterEach(() => void vi.useRealTimers());

const comesBack = async (page: Awaited<ReturnType<typeof runHook>>) => {
  await page.does(screen.covered);
  await page.does(screen.shown);
};

describe("useHelp: what may be sent", () => {
  it("knows it at once from the Home this phone saw last", async () => {
    keeps(homeOf(LONG_OVER));
    world.says = { home: onItsWay, mine: onItsWay };
    const page = await runHook(() => useHelp());
    expect(page.now()).toMatchObject({ off: "sending_closed", photos: true });
    await page.leaves();
  });

  it("says nothing until somebody has, and lets a player try when Home cannot be read", async () => {
    world.says = { home: onItsWay, mine: onItsWay };
    const waits = await runHook(() => useHelp());
    expect(waits.now().off).toBeUndefined();
    await waits.leaves();

    world.says = { home: refused(500, "internal"), mine: requests() };
    const page = await runHook(() => useHelp());
    expect(page.now().off).toBeNull();
    await page.leaves();

    world.helpOn = false;
    const switched = await runHook(() => useHelp());
    expect(switched.now().off).toBe("feature_off");
    await switched.leaves();
  });

  it("lets a player who left read the answers, and takes the server's word when something was refused", async () => {
    world.says = { home: refused(403, "not_member"), mine: requests(false) };
    const left = await runHook(() => useHelp());
    expect(left.now().off).toBe("not_member");
    expect(left.now().mine.data).toHaveLength(1);
    await left.leaves();

    world.says = { home: answered(homeOf()), mine: requests() };
    const page = await runHook(() => useHelp());
    expect(page.now().off).toBeNull();
    await page.does(() => page.now().refuse("sending_closed"));
    expect(page.now().off).toBe("sending_closed");
    await page.leaves();
  });

  it("asks again for everything on a pull: a refusal holds only until then", async () => {
    world.says = { home: answered(homeOf(LONG_OVER)), mine: requests() };
    const page = await runHook(() => useHelp());
    await page.does(() => page.now().refuse("feature_off"));
    world.says = { home: answered(homeOf()), mine: requests(false) };
    await page.does(() => page.now().pulled.pull());
    expect(page.now()).toMatchObject({ off: null, pulled: { pulling: false } });
    expect(page.now().mine.data).toHaveLength(1);
    await page.leaves();
  });
});

describe("useHelp: an answer nobody has read", () => {
  it("stands first and stays there once it is read, and the server is told which ones were seen", async () => {
    world.says["mine"] = requests(false, true, false);
    const page = await runHook(() => useHelp());
    const order = () => page.now().mine.data?.map(({ id }) => id);
    expect(page.now().answered).toBe(true);
    expect(order()).toEqual(["r2", "r1", "r3"]);
    expect(world.seen).toEqual([{ ids: ["r2"] }]);
    world.says["mine"] = requests(false, false, false);
    await comesBack(page);
    expect(page.now().mine.data?.some(({ unread }) => unread)).toBe(false);
    expect(page.now().answered).toBe(true);
    expect(order()).toEqual(["r2", "r1", "r3"]);
    await page.leaves();
  });

  it("does not turn the page around under somebody who is writing", async () => {
    world.says["mine"] = requests(false);
    const page = await runHook(() => useHelp());
    expect(page.now().answered).toBe(false);
    world.says["mine"] = requests(true);
    await comesBack(page);
    expect(page.now().mine.data?.[0]?.unread).toBe(true);
    expect(page.now().answered).toBe(false);
    await page.leaves();
  });

  it("has its place before it is there, when Home said that one waits", async () => {
    keeps(homeOf({}, 1));
    world.says = { home: onItsWay, mine: onItsWay };
    const page = await runHook(() => useHelp());
    expect(page.now().answered).toBe(true);
    await page.leaves();
  });
});
