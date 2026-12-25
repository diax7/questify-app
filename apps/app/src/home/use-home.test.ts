import { NOBODY_ANSWERS, newPhone, player, server } from "#src/testing/outside.ts";
import { answered } from "#src/testing/answers.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { holdClock, screen } from "#src/testing/screen.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const platform = vi.hoisted(() => ({ again: vi.fn(async () => undefined) }));
vi.mock("#src/home/use-home-config.ts", () => ({
  usePlatform: () => ({ config: undefined, ...platform }),
}));
const { useHome } = await import("#src/home/use-home.ts");

const MINE = "/v1/me/events";
const PUBLIC = "/v1/public/events";
const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-24T18:00:00Z");
const at = (hours: number) => new Date(NOW + hours * HOUR).toISOString();
const event = (id: string, statusNow: string, from: number, to: number) => ({
  id,
  joinCode: id.toUpperCase(),
  name: { ar: null, en: id },
  statusNow,
  status: "active",
  startsAt: at(from),
  endsAt: at(to),
});
type Row = ReturnType<typeof event>;
const listed = (...events: Row[]) => answered({ events, nextCursor: null });
const NONE = {
  [MINE]: listed(),
  [PUBLIC]: listed(event("market", "live", -1, 5), event("run", "scheduled", 9, 12)),
  "/v1/me/invitations": answered({ invitations: [] }),
  "/v1/me/operator-events": answered({ events: [] }),
  "/v1/me/daily": answered({ challenge: null, word: null }),
};

const home = () => runHook(() => useHome(true));
type Home = Awaited<ReturnType<typeof home>>;
const tonight = (page: Home) => page.now().tonight?.map(({ id }) => id);
const back = async (page: Home) => {
  await page.does(screen.away);
  await page.does(screen.back);
};

beforeEach(() => {
  newPhone();
  platform.again.mockClear();
  server.says = { ...NONE };
  holdClock();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Home, read as one page", () => {
  it("reads the player's profile and Questify's notices with it: on a look, a return and a pull", async () => {
    player.has();
    const page = await home();
    expect([player.reload, platform.again].map((read) => read.mock.calls.length)).toEqual([1, 1]);
    await back(page);
    expect([player.reload, platform.again].map((read) => read.mock.calls.length)).toEqual([2, 2]);
    await page.does(() => page.now().pull());
    expect([player.reload, platform.again].map((read) => read.mock.calls.length)).toEqual([3, 3]);
    expect(page.now()).toMatchObject({ pulling: false, missing: false });
    await page.leaves();
  });

  it("does not ask twice for a profile that is on its way when the app starts", async () => {
    player.is({ status: "signed_in", me: undefined, waiting: true });
    const page = await home();
    expect(player.reload).not.toHaveBeenCalled();
    expect(page.now().missing).toBe(false);
    await page.does(() => player.has());
    await back(page);
    expect(player.reload).toHaveBeenCalledOnce();
    await page.leaves();
  });

  it("says once that something is missing, whichever part it is, and one retry reads all of it", async () => {
    player.has();
    for (const part of Object.keys(NONE)) {
      server.says = { ...NONE, [part]: NOBODY_ANSWERS };
      const page = await home();
      expect(page.now().missing, part).toBe(true);
      server.says = { ...NONE };
      const before = player.reload.mock.calls.length;
      await page.does(() => page.now().retry());
      expect(page.now(), part).toMatchObject({ missing: false, retrying: false });
      expect(player.reload.mock.calls.length, part).toBe(before + 1);
      await page.leaves();
    }
  });

  it("counts a profile that did not load as missing", async () => {
    player.is({ status: "signed_in", me: undefined });
    const page = await home();
    expect(page.now().missing).toBe(true);
    await page.does(() => player.has());
    expect(page.now().missing).toBe(false);
    await page.leaves();
  });

  it("keeps what was read when it cannot be read again", async () => {
    player.has();
    server.says[MINE] = listed(event("mine", "live", -2, 5));
    const page = await home();
    server.says = {};
    await back(page);
    expect(page.now()).toMatchObject({ missing: false, now: { event: { id: "mine" } } });
    await page.leaves();
  });
});

describe("where to go tonight", () => {
  it("is for somebody without an event, signed in or not", async () => {
    const out = await home();
    expect(out.now()).toMatchObject({ known: true, now: null, missing: false });
    expect(tonight(out)).toEqual(["market", "run"]);
    await out.leaves();
    player.has();
    const signedIn = await home();
    expect(tonight(signedIn)).toEqual(["market", "run"]);
    await signedIn.leaves();
  });

  it("is said to be missing when it could not be read, and comes with a pull", async () => {
    server.says[PUBLIC] = NOBODY_ANSWERS;
    const page = await home();
    expect(page.now()).toMatchObject({ missing: true, tonight: null });
    server.says[PUBLIC] = NONE[PUBLIC];
    await page.does(() => page.now().pull());
    expect(page.now().missing).toBe(false);
    expect(tonight(page)).toEqual(["market", "run"]);
    await page.leaves();
  });

  it("is not asked for while an event is on or to come", async () => {
    player.has();
    for (const mine of [event("mine", "live", -2, 5), event("mine", "scheduled", 30, 40)]) {
      server.says[MINE] = listed(mine);
      const page = await home();
      expect(tonight(page)).toEqual([]);
      await page.leaves();
    }
    expect(server.times(PUBLIC)).toBe(0);
  });

  it("stands under an event that is over, without the player's own", async () => {
    player.has();
    server.says[MINE] = listed(event("mine", "ended", -9, -2), event("market", "ended", -30, -20));
    const page = await home();
    expect(page.now().now).toMatchObject({ state: "over", event: { id: "mine" } });
    expect(tonight(page)).toEqual(["run"]);
    expect(page.now().others.map(({ id }) => id)).toEqual(["market"]);
    await page.leaves();
  });
});

describe("a phone whose clock is hours ahead", () => {
  it("still shows the event that is on, by the time of the server's answer", async () => {
    player.has();
    vi.setSystemTime(NOW + 3 * HOUR);
    server.says[MINE] = {
      kind: "ok",
      status: 200,
      body: { events: [event("mine", "live", -2, 1)] },
      headers: new Headers({ date: new Date(NOW).toUTCString() }),
    };
    const page = await home();
    expect(page.now()).toMatchObject({ clock: NOW, now: { state: "live" } });
    await page.leaves();
  });
});
