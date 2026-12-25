import { screen } from "#src/testing/screen.ts";
import { aThing, player, server } from "#src/testing/own-player.ts";
import { runHook } from "#src/testing/run-hook.ts";
import type { LockerEntry } from "@questify/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFitting, useLocker } from "#src/screens/use-locker.ts";
import type { Locker, Thing } from "#src/screens/locker-shelf.ts";
import { useWear } from "#src/questify/use-wear.ts";

const shelf = vi.hoisted(() => ({ entries: [] as unknown[], seen: [] as string[][] }));
vi.mock("#src/questify/questify-api.ts", () => ({ fetchLevelRewards: async () => null }));
vi.mock("#src/questify/profile-api.ts", async (actual) => ({
  ...(await actual<object>()),
  wholeLocker: async () => shelf.entries,
  seeItems: async (_session: unknown, ids: string[]) => shelf.seen.push(ids) > 0,
}));

const [old, dune, oryx] = [aThing("old"), aThing("dune"), aThing("oryx", "character")];
const entry = (item: LockerEntry["item"], seen = true): LockerEntry => ({
  item,
  earnedAt: "2026-12-24T10:00:00Z",
  source: { kind: "level", level: 2 },
  seen,
});
const locker: Locker = { entries: [old, dune, oryx].map((one) => entry(one)), rewards: null };
const own = (item: LockerEntry["item"]): Thing => ({
  key: item.id,
  what: "own",
  entry: entry(item),
});
const waiting: Thing = {
  key: "far",
  what: "level",
  item: aThing("far"),
  level: 8,
  xpFrom: 3500,
};

/** The player before their mirror, in the old frame. */
async function room() {
  const hook = await runHook(() => ({
    ...useFitting(player.use(), locker),
    elsewhere: useWear().wear,
  }));
  return {
    ...hook,
    frame: () => hook.now().shown.equipment.frame?.id,
    tries: (thing: Thing) => hook.does(() => hook.now().choose("frame", thing)),
    presses: (what: "save" | "undo" | "told" | "putDown") => hook.does(() => hook.now()[what]()),
  };
}

/** The new frame was saved: the server has it and could not say so, and nothing could be read. */
async function lost() {
  const mirror = await room();
  await mirror.tries(own(dune));
  Object.assign(server, { saves: "lost", reads: false });
  await mirror.presses("save");
  Object.assign(server, { saves: "heard", reads: true });
  return mirror;
}

beforeEach(async () => {
  screen.shown();
  await player.arrives({
    things: [old, dune, oryx],
    equipment: { character: null, frame: old, title: null },
  });
});

describe("the fitting room", () => {
  it("shows at once what is tried on, and saves it with one press", async () => {
    const mirror = await room();
    expect(mirror.now()).toMatchObject({ changed: false, saved: false });
    await mirror.tries(own(dune));
    expect(mirror.frame()).toBe("dune");
    expect(mirror.now().changed).toBe(true);
    expect(server.equipment.frame).toEqual(old);
    await mirror.presses("save");
    expect(server.equipment.frame).toEqual(dune);
    expect(mirror.now()).toMatchObject({ changed: false, saved: true, problem: null });
    await mirror.presses("told");
    expect(mirror.now().saved).toBe(false);
    // Nothing of it is left behind: what is put on elsewhere shows here too.
    await mirror.does(() => mirror.now().elsewhere([old]));
    expect(mirror.frame()).toBe("old");
    expect(mirror.now().changed).toBe(false);
    await mirror.leaves();
  });

  it("takes every change back with one press, and knows when the old look was put on again", async () => {
    const mirror = await room();
    await mirror.tries(own(dune));
    await mirror.does(() => mirror.now().choose("character", own(oryx)));
    expect(mirror.now().shown.equipment).toMatchObject({ character: oryx, frame: dune });
    await mirror.presses("undo");
    expect(mirror.now().shown.equipment).toEqual(server.equipment);
    await mirror.tries(own(dune));
    await mirror.tries(own(old));
    expect(mirror.now().changed).toBe(false);
    await mirror.presses("save");
    expect(server.asked).toEqual([]);
    await mirror.leaves();
  });

  it("holds up what still waits without putting it on", async () => {
    const mirror = await room();
    await mirror.tries(waiting);
    expect(mirror.frame()).toBe("far");
    expect(mirror.now()).toMatchObject({ held: waiting, changed: false });
    await mirror.tries(waiting);
    expect(mirror.now().held).toBeNull();
    await mirror.tries(waiting);
    await mirror.presses("putDown");
    expect(mirror.frame()).toBe("old");
    await mirror.leaves();
  });
});

describe("a look that could not be saved", () => {
  it("stays on the stage to be saved again, and Undo goes back to what others see", async () => {
    const mirror = await room();
    await mirror.tries(own(dune));
    server.saves = "deaf";
    await mirror.presses("save");
    expect(mirror.now()).toMatchObject({ changed: true, saved: false, unsure: false });
    expect(mirror.now().problem).not.toBeNull();
    await mirror.presses("undo");
    expect(mirror.now().problem).toBeNull();
    expect(mirror.frame()).toBe(server.equipment.frame?.id);
    await mirror.leaves();
  });

  it("can only be saved while nobody knows whether it arrived, also with the old one on", async () => {
    const mirror = await room();
    await mirror.tries(own(dune));
    Object.assign(server, { saves: "lost", reads: false });
    await mirror.presses("save");
    expect(mirror.now()).toMatchObject({ changed: true, unsure: true });
    // The phone still believes in the old frame, the server already has the new one.
    await mirror.tries(own(old));
    expect(mirror.now()).toMatchObject({ changed: true, unsure: true, problem: null });
    Object.assign(server, { saves: "heard", reads: true });
    await mirror.presses("save");
    expect(server.equipment.frame).toEqual(old);
    expect(mirror.now()).toMatchObject({ changed: false, unsure: false, saved: true });
    await mirror.leaves();
  });
});

describe("a look that was lost on its way", () => {
  it("does not come up again once it is known and something else is worn", async () => {
    const mirror = await lost();
    await mirror.tries(waiting);
    await mirror.presses("putDown");
    await mirror.does(player.comesBack);
    expect(mirror.now()).toMatchObject({ changed: false, unsure: false });
    await mirror.does(() => mirror.now().elsewhere([old]));
    expect(mirror.frame()).toBe("old");
    expect(mirror.now().changed).toBe(false);
    await mirror.leaves();
  });

  it("gives way to what was chosen since, and Undo goes back to it", async () => {
    const mirror = await lost();
    await mirror.tries(own(old));
    await mirror.does(() => mirror.now().choose("character", own(oryx)));
    await mirror.does(player.comesBack);
    expect(mirror.now()).toMatchObject({ changed: true, unsure: false });
    expect(mirror.now().shown.equipment).toMatchObject({ character: oryx, frame: old });
    await mirror.presses("undo");
    expect(mirror.frame()).toBe("dune");
    await mirror.leaves();
  });
});

describe("the shelves", () => {
  it("keep the tag of what was new until the player leaves, and tell the server it was seen", async () => {
    shelf.entries = [entry(dune, false), entry(old)];
    const shelves = await runHook(useLocker);
    expect(shelves.now().data?.entries).toHaveLength(2);
    expect([...shelves.now().fresh]).toEqual(["dune"]);
    expect(shelf.seen).toEqual([["dune"]]);
    shelf.entries = [entry(dune), entry(old)];
    await shelves.does(() => shelves.now().pull());
    expect([...shelves.now().fresh]).toEqual(["dune"]);
    expect(shelf.seen).toHaveLength(1);
    await shelves.leaves();
  });
});
