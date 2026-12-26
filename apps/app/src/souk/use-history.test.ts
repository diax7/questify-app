import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { answered } from "#src/testing/answers.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { screen } from "#src/testing/screen.ts";
import { balanceOf, emptyPurses, noteBalance } from "#src/event/purse.ts";

type Asked = Parameters<Session["request"]>[0];
type Says = () => AuthedResult | Promise<AuthedResult>;

/** The server: what it says to each kind of question, and what it was asked. */
const server = vi.hoisted(() => ({ asked: [] as string[], says: {} as Record<string, Says> }));
const event = vi.hoisted(() => ({ shop: true }));

vi.mock("#src/api/app-session.ts", () => ({
  keyValueStore: {},
  api: {
    session: {
      request: async ({ path }: Asked) => {
        const what = path.split("?")[0]!.split("/").at(-1)!;
        server.asked.push(what);
        return server.says[what]?.() ?? { kind: "network" };
      },
    },
  },
}));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ featureOn: (feature: string) => feature === "shop" && event.shop }),
}));

const { useHistory } = await import("#src/souk/use-history.ts");

const shop = (balance: number, state = "open") =>
  answered({ shop: { state, desk: { state: "open" } }, balance, rewards: [], redemptions: [] });
const opens = () => runHook(() => useHistory("fair"));
/** The page is open, and its question about the purse is answered later. */
async function asks() {
  const answers: ((answer: AuthedResult) => void)[] = [];
  server.says["shop"] = () => new Promise((resolve) => answers.push(resolve));
  const page = await opens();
  return { late: (answer: AuthedResult) => page.does(() => answers[0]!(answer)) };
}

beforeEach(() => {
  screen.shown();
  emptyPurses();
  event.shop = true;
  server.asked.length = 0;
  server.says = {
    activity: () => answered({ entries: [], nextCursor: null }),
    shop: () => shop(140),
  };
});

describe("the purse over the points history", () => {
  it("is there also when the history is the first page that opens, and is new with every look", async () => {
    const page = await opens();
    expect(balanceOf("fair")).toBe(140);
    server.says["shop"] = () => shop(170);
    await page.does(() => page.now().again());
    expect(balanceOf("fair")).toBe(170);
  });

  it("goes when the shop has closed, and stays when nobody could say what is in it", async () => {
    noteBalance("fair", 140);
    server.says["shop"] = () => ({ kind: "network" });
    const page = await opens();
    expect(balanceOf("fair")).toBe(140);
    server.says["shop"] = () => shop(140, "closed");
    await page.does(() => page.now().again());
    expect(balanceOf("fair")).toBeNull();
  });

  it("is not asked for in an event without a shop", async () => {
    event.shop = false;
    const page = await opens();
    expect(server.asked).toContain("activity");
    expect(server.asked).not.toContain("shop");
    expect(page.now().record).not.toBeNull();
  });

  it("is nobody's any more when the player signed out while it was on its way", async () => {
    const { late } = await asks();
    emptyPurses();
    await late(shop(140));
    expect(balanceOf("fair")).toBeNull();
  });

  it("keeps the number that came meanwhile: points that are spent do not come back", async () => {
    noteBalance("fair", 140);
    const { late } = await asks();
    // The player has reserved a prize of 40 before the answer came, which tells how it was before.
    noteBalance("fair", 100);
    await late(shop(140));
    expect(balanceOf("fair")).toBe(100);
  });
});
