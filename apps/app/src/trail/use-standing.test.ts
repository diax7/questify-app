import { runHook } from "#src/testing/run-hook.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Quest, QuestsView } from "#src/event/quests-api.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";
import type { TrailMemory } from "#src/trail/trail-memory.ts";

/** The clock of the lantern that catches light, by the way to its end, whether the tab is looked at, and the phone's settings. */
const scene = vi.hoisted(() => ({
  ends: (): void => undefined,
  looked: true,
  words: 1,
  hears: false,
}));

vi.mock("react-native", () => ({
  Animated: {
    Value: class {
      at = 0;
    },
    timing: () => ({
      start: (ended: () => void) => void Object.assign(scene, { ends: ended }),
      stop: () => undefined,
    }),
  },
  useWindowDimensions: () => ({ fontScale: scene.words }),
}));
vi.mock("expo-router", () => ({ useIsFocused: () => scene.looked }));
vi.mock("#src/api/app-session.ts", () => ({
  keyValueStore: { getItem: async () => null, setItem: async () => undefined },
}));
vi.mock("#src/event/EventContext.tsx", () => ({ useEvent: () => ({ eventId: "fair" }) }));
vi.mock("#src/motion/settings.ts", () => ({
  useReduceMotion: () => false,
  useScreenReader: () => scene.hears,
}));
vi.mock("#src/motion/timing.ts", () => ({ ease: {}, nativeDriver: true }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));

const { keyValueStore } = await import("#src/api/app-session.ts");
const { sheetOpened } = await import("#src/components/sheet-count.ts");
const { emptyTrails, noteTrail, useTrailMemory } = await import("#src/trail/trail-memory.ts");
const { useSteady } = await import("#src/trail/use-standing.ts");

/** A list of four quests, these of them finished. */
const list = (done: string): QuestsView =>
  aList(
    aStage(
      "souk",
      [..."abcd"].map((id) => aQuest(id, done.includes(id) ? { state: "done", done: 1 } : {})),
    ),
  );

/** A list whose first quest can be done three times and was done so often. */
const again = (done: number, upNextId: string): QuestsView => ({
  ...aList(
    aStage("souk", [
      aQuest("a", { repeatCap: 3, done, state: done === 3 ? "done" : "open" }),
      aQuest("b"),
    ]),
  ),
  upNextId,
});

/** The page of a player whose phone remembers this of the trail, with this list. */
async function page(first: QuestsView, memory: TrailMemory) {
  await noteTrail(keyValueStore, "fair", memory);
  let view = first;
  const hook = await runHook(() =>
    useSteady({ view, memory: useTrailMemory("fair") ?? {}, opened: null }),
  );
  return {
    ...hook,
    brings: (next: QuestsView) => {
      view = next;
      return hook.draws();
    },
  };
}

/** Whether a player whose phone remembers this gets the list. */
async function listed(memory: TrailMemory): Promise<boolean> {
  const trail = await page(list("a"), { lit: ["a"], ...memory });
  const { listed: said } = trail.now();
  await trail.leaves();
  emptyTrails();
  return said;
}

beforeEach(() => {
  Object.assign(scene, { looked: true, words: 1, hears: false });
});
afterEach(() => emptyTrails());

describe("how a player stands on the trail", () => {
  it("counts a lantern as it catches light, not while it waits under the quest's page", async () => {
    const closes = sheetOpened();
    const trail = await page(list("a"), { lit: ["a"] });
    await trail.brings(list("ab"));
    expect(trail.now()).toMatchObject({ done: 1, total: 4, lanterns: { waits: true } });
    await trail.does(closes);
    expect(trail.now()).toMatchObject({ done: 2, lanterns: { waits: false } });
    await trail.leaves();
  });

  it("keeps the lantern of a quest that ended on a page of its own, such as the scanner's, until the player is back", async () => {
    const trail = await page(list("a"), { lit: ["a"] });
    scene.looked = false;
    await trail.brings(list("ab"));
    expect(trail.now()).toMatchObject({ done: 1, lanterns: { waits: true } });
    scene.looked = true;
    await trail.draws();
    expect(trail.now()).toMatchObject({ done: 2, lanterns: { waits: false } });
    await trail.leaves();
  });

  it("changes nothing on the road while a lantern catches light, and has the newest list right after", async () => {
    const trail = await page(list("a"), { lit: ["a"] });
    const [kindling, newer] = [list("ab"), list("abc")];
    await trail.brings(kindling);
    await trail.brings(newer);
    expect(trail.now()).toMatchObject({ view: kindling, next: { id: "c" }, done: 2 });
    await trail.does(() => scene.ends());
    expect(trail.now()).toMatchObject({ view: newer, next: { id: "d" } });
    await trail.leaves();
  });

  it("counts a quest that can be done again from its first time on, and lights its lamp as the fennec walks on", async () => {
    const trail = await page(again(0, "a"), { lit: [] });
    await trail.brings(again(1, "a"));
    expect(trail.now()).toMatchObject({ done: 1, total: 2, open: false, next: { id: "a" } });
    expect(trail.now().lanterns.kindled).toBeNull();
    const closes = sheetOpened();
    await trail.brings(again(3, "b"));
    expect(trail.now()).toMatchObject({
      done: 1,
      lanterns: { waits: true, kindled: { id: "a", walks: true } },
    });
    await trail.does(closes);
    expect(trail.now()).toMatchObject({ done: 1, lanterns: { waits: false } });
    await trail.leaves();
  });

  it("opens the gate once every lantern burns and nothing is next, though one could have been done again", async () => {
    const closed = aQuest("a", { repeatCap: 3, done: 1, state: "closed" });
    const last = (fields: Partial<Quest>) => aList(aStage("souk", [closed, aQuest("b", fields)]));
    const trail = await page(last({}), { lit: ["a"] });
    expect(trail.now()).toMatchObject({ done: 1, open: false });
    await trail.brings(last({ state: "done", done: 1 }));
    expect(trail.now()).toMatchObject({ done: 2, total: 2, open: true, next: null });
    await trail.leaves();
  });

  it("counts every finished quest at once for a player who reads the list", async () => {
    const trail = await page(list("a"), { lit: ["a"], list: true });
    await trail.brings(list("ab"));
    expect(trail.now()).toMatchObject({ listed: true, done: 2 });
    await trail.leaves();
  });

  it("gives the list first to who hears the screen or reads very large words, until they choose", async () => {
    expect(await listed({})).toBe(false);
    scene.words = 1.4;
    expect(await listed({})).toBe(true);
    Object.assign(scene, { words: 1, hears: true });
    expect(await listed({})).toBe(true);
    expect(await listed({ list: false })).toBe(false);
  });
});
