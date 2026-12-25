import { aThing, player, server } from "#src/testing/own-player.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { MESSAGES } from "@questify/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { useWear } from "#src/questify/use-wear.ts";

const dune = aThing("dune");
const star = aThing("star", "title");

const button = async () => {
  const hook = await runHook(useWear);
  return { ...hook, presses: () => hook.does(() => hook.now().wear([dune, star])) };
};

beforeEach(() => player.arrives({ things: [dune, star] }));

describe("Wear it now", () => {
  it("puts everything on at once and leaves the rest of the look as it is", async () => {
    const oryx = aThing("oryx", "character");
    server.equipment = { ...server.equipment, character: oryx };
    server.things = [...server.things, oryx];
    const wear = await button();
    expect(wear.now().wears([dune])).toBe(false);
    await wear.presses();
    expect(wear.now().wears([dune, star])).toBe(true);
    expect(server.equipment).toEqual({ character: oryx, frame: dune, title: star });
    await wear.leaves();
  });

  it("says that they wear it when only the answer got lost, and why not when it never arrived", async () => {
    const wear = await button();
    server.saves = "deaf";
    await wear.presses();
    expect(wear.now().wears([dune])).toBe(false);
    expect(wear.now()).toMatchObject({ busy: false, problem: MESSAGES["profile.saveFailed"] });
    server.saves = "lost";
    await wear.presses();
    expect(wear.now().wears([dune, star])).toBe(true);
    expect(wear.now().problem).toBeNull();
    await wear.leaves();
  });
});
