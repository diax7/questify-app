import { holdClock, place } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import type { LevelRewards, ProfileItem } from "@questify/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Me } from "#src/auth/player.tsx";
import { momentStarted, sheetOpened } from "#src/components/sheet-count.ts";
import { beat } from "#src/motion/timing.ts";
import type { LevelUp } from "#src/questify/level.ts";
import { isTab, together, useLevelUp } from "#src/questify/use-level-up.ts";
import { emptyYou, YOU_KEY } from "#src/questify/you-memory.ts";

const phone = vi.hoisted(() => ({ data: new Map<string, string>(), road: null as unknown }));
vi.mock("#src/api/app-session.ts", () => ({
  api: { session: {} },
  keyValueStore: {
    getItem: async (key: string) => phone.data.get(key) ?? null,
    setItem: async (key: string, value: string) => void phone.data.set(key, value),
    removeItem: async (key: string) => void phone.data.delete(key),
  },
}));
vi.mock("#src/questify/questify-api.ts", () => ({ fetchLevelRewards: async () => phone.road }));

const item = (id: string, kind: ProfileItem["kind"]): ProfileItem => ({
  id,
  kind,
  name: { ar: id, en: id },
  visualKey: id,
});
const dune = item("dune", "frame");
const guide = item("guide", "title");
const star = item("star", "frame");
const traveller = { ar: "رحّالة", en: "Traveller" };

const post = (level: number, given: ProfileItem | null, owned = true) => ({
  level,
  xp: level * 100,
  item: given,
  owned,
});
const road = {
  level: 12,
  levels: [post(10, star), post(11, guide), post(12, dune), post(13, item("next", "title"), false)],
} as unknown as LevelRewards;

const player = (level: number, id = "me") =>
  ({ id, questify: { level, title: traveller } }) as unknown as Me;

const told = () => {
  const kept = phone.data.get(YOU_KEY);
  return kept === undefined ? undefined : JSON.parse(kept).you.level;
};

beforeEach(() => {
  holdClock();
  emptyYou();
  phone.data.clear();
  phone.road = road;
  place.segments = ["(questify)", "home"];
});
afterEach(() => {
  vi.useRealTimers();
});

/** The app with this player; it was closed at level `before`. */
async function app(me: Me | undefined, before?: number) {
  if (before !== undefined) phone.data.set(YOU_KEY, JSON.stringify({ you: { level: before } }));
  const now = { me };
  const hook = await runHook(() => useLevelUp(now.me));
  return {
    ...hook,
    becomes: async (next: Me | undefined) => {
      now.me = next;
      await hook.draws();
    },
    goes: async (segments: string[]) => {
      place.segments = segments;
      await hook.draws();
    },
    waits: (ms: number) => hook.does(() => vi.advanceTimersByTime(ms)),
  };
}

describe("where a celebration may come by itself", () => {
  it.each([
    [["(questify)", "journey"], true],
    [["event", "[eventId]", "(tabs)", "quests"], true],
    [["event", "[eventId]", "(tabs)", "scan"], false],
    [["event", "[eventId]", "quest", "[questId]"], false],
    [["operator", "[eventId]", "(tabs)", "desk"], false],
    [["locker"], false],
    [[], false],
  ])("%j: %s", (segments, allowed) => {
    expect(isTab(segments)).toBe(allowed);
  });
});

describe("two levels before anybody could celebrate", () => {
  const eleven: LevelUp = { level: 11, title: traveller, items: [guide] };
  const twelve: LevelUp = { level: 12, title: traveller, items: [guide, dune] };

  it("are one party: the higher one, with what both gave, each thing once", () => {
    for (const [first, second] of [
      [eleven, twelve],
      [twelve, eleven],
    ] as const)
      expect(together({ reached: first, here: false }, { reached: second, here: true })).toEqual({
        reached: { level: 12, title: traveller, items: [guide, dune] },
        here: true,
      });
  });
});

describe("the celebration of a new level", () => {
  it("comes once, with what the levels since the last one gave", async () => {
    const us = await app(player(12), 10);
    expect(us.now().reached).toBeNull();
    await us.waits(beat.count);
    expect(us.now().reached).toEqual({ level: 12, title: traveller, items: [guide, dune] });
    expect(told()).toBe(12);
    await us.does(() => us.now().close());
    await us.waits(beat.count * 4);
    expect(us.now().reached).toBeNull();
    await us.leaves();
  });

  it("only notes where a player stands when this phone meets them", async () => {
    const us = await app(player(12));
    await us.waits(beat.count * 4);
    expect(us.now().reached).toBeNull();
    expect(told()).toBe(12);
    await us.becomes(player(13));
    await us.waits(beat.count);
    expect(us.now().reached?.level).toBe(13);
    await us.leaves();
  });

  it("still comes where the rewards cannot be read, without a thing", async () => {
    phone.road = null;
    const us = await app(player(12), 11);
    await us.waits(beat.count);
    expect(us.now().reached).toEqual({ level: 12, title: traveller, items: [] });
    await us.leaves();
  });

  it("waits for a tab, and for a sheet or a moment on it to be over", async () => {
    place.segments = ["event", "[eventId]", "quest", "[questId]"];
    const us = await app(player(12), 11);
    await us.waits(beat.count * 4);
    expect(us.now().reached).toBeNull();
    const closed = sheetOpened();
    const over = momentStarted();
    await us.goes(["event", "[eventId]", "(tabs)", "index"]);
    await us.waits(beat.count * 4);
    await us.does(closed);
    await us.waits(beat.count * 4);
    expect(us.now().reached).toBeNull();
    await us.does(over);
    await us.waits(beat.count - 1);
    expect(us.now().reached).toBeNull();
    await us.waits(1);
    expect(us.now().reached?.level).toBe(12);
    await us.leaves();
  });

  it("comes at once on the page whose own result it belongs to, and not a second time from the profile", async () => {
    place.segments = ["daily", "word"];
    const us = await app(player(11), 11);
    await us.does(() => us.now().celebrate({ level: 12, title: traveller, items: [dune] }));
    await us.waits(beat.count);
    expect(us.now().reached).toEqual({ level: 12, title: traveller, items: [dune] });
    await us.becomes(player(12));
    await us.does(() => us.now().close());
    await us.goes(["(questify)", "home"]);
    await us.waits(beat.count * 4);
    expect(us.now().reached).toBeNull();
    await us.leaves();
  });

  it("is one player's: what waits when they sign out never comes to the next", async () => {
    place.segments = ["settings"];
    const us = await app(player(12), 11);
    await us.waits(beat.count);
    await us.becomes(undefined);
    await us.does(() => us.now().celebrate({ level: 14, title: traveller }));
    phone.data.clear();
    await us.does(emptyYou);
    await us.goes(["(questify)", "home"]);
    await us.becomes(player(3, "somebody else"));
    await us.waits(beat.count * 4);
    expect(us.now().reached).toBeNull();
    expect(told()).toBe(3);
    await us.leaves();
  });
});
