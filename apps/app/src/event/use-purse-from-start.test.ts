import { place } from "#src/testing/screen.ts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { balanceOf, emptyPurses, noteBalance } from "#src/event/purse.ts";
import { usePurseFromStart } from "#src/event/use-purse-from-start.ts";
import { answered } from "#src/testing/answers.ts";
import { aHome } from "#src/testing/home.ts";
import { runHook } from "#src/testing/run-hook.ts";

const world = vi.hoisted(() => ({
  status: "signed_in",
  asks: [] as ((answer: unknown) => void)[],
  kept: undefined as unknown,
}));
vi.mock("#src/api/app-session.ts", () => ({
  api: { session: { request: () => new Promise((resolve) => world.asks.push(resolve)) } },
  keyValueStore: {},
}));
vi.mock("#src/auth/player.tsx", () => ({ usePlayer: () => ({ state: { status: world.status } }) }));
vi.mock("#src/event/kept-homes.ts", () => ({ keptHome: () => Promise.resolve(world.kept) }));

const EVENT = "event-1";
const visit = (path: string) => {
  place.path = path;
  return runHook(() => usePurseFromStart(EVENT));
};
const homeWith = (balance: number) => answered(aHome(balance));

beforeEach(() => {
  Object.assign(world, { status: "signed_in", kept: undefined });
  world.asks.length = 0;
});
afterEach(() => {
  emptyPurses();
  place.path = "/home";
});

it("asks for the purse where a visit begins at a quest, once the player is known", async () => {
  world.status = "loading";
  const page = await visit(`/event/${EVENT}/quests`);
  expect(world.asks).toHaveLength(0);
  world.status = "signed_in";
  await page.draws();
  expect([balanceOf(EVENT), world.asks.length]).toEqual([null, 1]);
  await page.does(() => world.asks[0]?.(homeWith(140)));
  expect(balanceOf(EVENT)).toBe(140);
  // Another page of the event is no new visit.
  place.path = `/event/${EVENT}/rewards`;
  await page.draws();
  expect(world.asks).toHaveLength(1);
  await page.leaves();
});

it("shows the kept number until the server's, and never an older one over a payment", async () => {
  world.kept = { standing: { status: "active", balance: 90 }, shopWindow: null };
  const page = await visit(`/event/${EVENT}/quests`);
  expect(balanceOf(EVENT)).toBe(90);
  noteBalance(EVENT, 160);
  await page.does(() => world.asks[0]?.(homeWith(140)));
  expect(balanceOf(EVENT)).toBe(160);
  await page.leaves();
});

it("leaves the event's Home to read its own", async () => {
  const page = await visit(`/event/${EVENT}`);
  expect(world.asks).toHaveLength(0);
  await page.leaves();
});
