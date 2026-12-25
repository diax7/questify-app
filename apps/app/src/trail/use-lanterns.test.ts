import { runHook } from "#src/testing/run-hook.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Category } from "#src/event/quests-api.ts";
import { aQuest, aStage } from "#src/testing/quests.ts";

/** The clocks that run, each by the way to its end, and what the player has set. */
const scene = vi.hoisted(() => ({ runs: [] as (() => void)[], calm: false }));

vi.mock("react-native", () => {
  class Value {
    at: number;
    constructor(at: number) {
      this.at = at;
    }
  }
  return {
    Animated: {
      Value,
      // A clock says once that it has ended: by itself, or because it was stopped.
      timing: () => {
        const clock: { ended?: (() => void) | undefined } = {};
        const end = () => {
          const { ended } = clock;
          clock.ended = undefined;
          ended?.();
        };
        const start = (ended: () => void) => {
          clock.ended = ended;
          scene.runs.push(end);
        };
        return { start, stop: end };
      },
    },
  };
});
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("#src/api/app-session.ts", () => ({
  keyValueStore: { getItem: async () => null, setItem: async () => undefined },
}));
vi.mock("#src/motion/settings.ts", () => ({ useReduceMotion: () => scene.calm }));
vi.mock("#src/motion/timing.ts", () => ({ ease: {}, nativeDriver: true }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));

const { keyValueStore } = await import("#src/api/app-session.ts");
const { sheetOpened } = await import("#src/components/sheet-count.ts");
const { emptyTrails, noteTrail, useTrailMemory } = await import("#src/trail/trail-memory.ts");
const { useLanterns } = await import("#src/trail/use-lanterns.ts");

const EVENT = "fair";
type Shown = Readonly<{ stages: readonly Category[]; nextId: string | null; opened: string }>;

/** A road of four quests with these finished, and the next of them; the page of `opened` was the last one open. */
const road = (done: string, nextId: string | null, opened = ""): Shown => ({
  stages: [
    aStage(
      "souk",
      [..."abcd"].map((id) => aQuest(id, done.includes(id) ? { state: "done", done: 1 } : {})),
    ),
  ],
  nextId,
  opened,
});

/** A trail whose player has been on it before, with these lanterns lit. */
async function trail(first: Shown, lit: readonly string[]) {
  await noteTrail(keyValueStore, EVENT, { lit });
  let shown = first;
  const hook = await runHook(() => {
    const memory = useTrailMemory(EVENT) ?? {};
    return { ...useLanterns({ eventId: EVENT, memory, here: true, ...shown }), lit: memory.lit };
  });
  return {
    ...hook,
    shows: (next: Shown) => {
      shown = next;
      return hook.draws();
    },
  };
}

beforeEach(() => {
  Object.assign(scene, { runs: [], calm: false });
});
afterEach(() => emptyTrails());

describe("the lantern of a quest that was just finished", () => {
  it("waits, dark, under the quest's page, burns as the player looks at the road, and is noted then", async () => {
    const page = await trail(road("a", "b"), ["a"]);
    const closes = sheetOpened();
    await page.shows(road("ab", "c", "b"));
    expect(page.now()).toMatchObject({ kindled: { id: "b", walks: true }, waits: true });
    expect(scene.runs).toHaveLength(0);
    await page.does(closes);
    expect(page.now()).toMatchObject({ waits: false, lit: ["a"] });
    await page.does(() => scene.runs[0]?.());
    expect(page.now()).toMatchObject({ kindled: null, lit: ["a", "b"] });
    await page.leaves();
  });

  it("is noted also when the player leaves while it catches light, so it never does so twice", async () => {
    const page = await trail(road("a", "b"), ["a"]);
    await page.shows(road("ab", "c", "b"));
    expect(page.now()).toMatchObject({ kindled: { id: "b" }, waits: false, lit: ["a"] });
    const closes = sheetOpened();
    await page.draws();
    expect(page.now()).toMatchObject({ kindled: null, lit: ["a", "b"] });
    await page.does(closes);
    expect(scene.runs).toHaveLength(1);
    await page.leaves();
  });

  it("sends the fennec on when several quests were done in a row, and leaves it where the next stop is the same", async () => {
    const page = await trail(road("a", "b"), ["a"]);
    const closes = sheetOpened();
    await page.shows(road("ab", "c", "b"));
    await page.shows(road("abc", "d", "c"));
    expect(page.now().kindled).toMatchObject({ id: "c", walks: true });
    await page.does(closes);
    await page.does(() => scene.runs[0]?.());
    await page.leaves();
    // Out of its order: the player scanned the last one, and "b" is still next.
    const other = await trail(road("a", "b"), ["a"]);
    await other.shows(road("ad", "b", "d"));
    expect(other.now().kindled).toMatchObject({ id: "d", walks: false });
    await other.leaves();
  });

  it("begins its moment once, though a later list names another next stop", async () => {
    const page = await trail(road("a", "b"), ["a"]);
    await page.shows(road("ab", "c", "b"));
    const { kindled } = page.now();
    await page.shows(road("ab", "d", "b"));
    expect(page.now().kindled).toBe(kindled);
    expect(scene.runs).toHaveLength(1);
    await page.leaves();
  });

  it("simply burns without motion", async () => {
    scene.calm = true;
    const page = await trail(road("a", "b"), ["a"]);
    await page.shows(road("ab", "c", "b"));
    expect(page.now()).toMatchObject({ kindled: null, waits: false, lit: ["a", "b"] });
    expect(scene.runs).toHaveLength(0);
    await page.leaves();
  });
});
