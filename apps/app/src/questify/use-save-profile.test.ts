import { aThing, alerts, answers, player, server } from "#src/testing/own-player.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { MESSAGES, type ProfilePatch } from "@questify/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { useSaveProfile } from "#src/questify/use-save-profile.ts";
import { refused } from "#src/testing/answers.ts";

const [dune, star, scout] = [aThing("dune"), aThing("star"), aThing("scout", "title")];
const DUNE: ProfilePatch = { frameId: dune.id };
const FAILED = MESSAGES["profile.saveFailed"];

const page = async () => {
  const hook = await runHook(() => ({ me: player.use(), ...useSaveProfile() }));
  return { ...hook, saves: (change = DUNE) => hook.does(() => hook.now().save(change)) };
};

/** Saves, and leaves the page before the answer is there. It comes when the test lets it. */
async function goesOn(saves: typeof server.saves, change = DUNE) {
  const own = await page();
  const comes: (() => void)[] = [];
  Object.assign(server, { saves, after: new Promise<void>((done) => comes.push(done)) });
  await own.does(() => void own.now().save(change));
  expect(own.now().busy).toBe(true);
  await own.leaves();
  // From here on the server answers at once again.
  Object.assign(server, { saves: "heard", after: Promise.resolve() });
  return () => own.does(comes[0]!);
}
const buttons = () => alerts.mock.lastCall?.[2]?.map(({ text }) => text);

beforeEach(() => player.arrives({ things: [dune, star, scout] }));

describe("a change of the profile", () => {
  it("stands everywhere with the answer to it, and nothing is read a second time", async () => {
    const own = await page();
    expect(own.now().saved).toBe(false);
    await own.saves();
    expect(own.now()).toMatchObject({ saved: true, busy: false, problem: null, unsure: false });
    expect(own.now().me.equipment?.frame).toEqual(dune);
    expect(server.asked).toEqual(["PATCH /v1/me"]);
    await own.does(own.now().clear);
    expect(own.now().saved).toBe(false);
    await own.leaves();
  });

  it.each([{ saves: "lost" as const }, { saves: refused(504, "unavailable", {}, null) }])(
    "is judged by the profile when its answer got lost: %j",
    async ({ saves }) => {
      const own = await page();
      server.saves = saves;
      await own.saves();
      expect(server.asked).toEqual(["PATCH /v1/me", "GET /v1/me"]);
      const arrived = saves === "lost";
      expect(own.now()).toMatchObject({ saved: arrived, busy: false, unsure: false });
      expect(own.now().problem).toEqual(arrived ? null : FAILED);
      expect(own.now().me.equipment?.frame).toEqual(arrived ? dune : null);
      await own.leaves();
    },
  );

  it("is open as long as the profile cannot be read, and settled as soon as it can", async () => {
    const own = await page();
    Object.assign(server, { saves: "lost", reads: false });
    await own.saves();
    expect(own.now()).toMatchObject({ saved: false, unsure: true, problem: FAILED });
    server.reads = true;
    await own.does(player.comesBack);
    expect(own.now()).toMatchObject({ saved: true, unsure: false });
    await own.leaves();
  });

  it.each([
    { saves: "deaf", saved: false },
    { saves: "lost", saved: true },
  ])("is as open as what was read while it was on its way: %j", async ({ saves, saved }) => {
    const own = await page();
    const comes: (() => void)[] = [];
    Object.assign(server, { saves, after: new Promise<void>((done) => comes.push(done)) });
    await own.does(() => void own.now().save(DUNE));
    server.after = Promise.resolve();
    await own.does(player.reads);
    server.reads = false;
    await own.does(comes[0]!);
    expect(own.now()).toMatchObject({ saved, unsure: !saved, problem: saved ? null : FAILED });
    await own.leaves();
  });

  it("is refused in the server's own words", async () => {
    const own = await page();
    server.saves = refused(422, "not_owned");
    await own.saves();
    expect(own.now().problem).toEqual({ ar: "خطأ", en: "Error" });
    expect(own.now()).toMatchObject({ saved: false, busy: false, unsure: false });
    expect(server.asked).toEqual(["PATCH /v1/me"]);
    expect(alerts).not.toHaveBeenCalled();
    await own.leaves();
  });
});

describe("a change that fails when its player has gone on", () => {
  it("is told where they are, and one press tries it again", async () => {
    const comes = await goesOn("deaf");
    expect(alerts).not.toHaveBeenCalled();
    await comes();
    expect(alerts).toHaveBeenCalledExactlyOnceWith(FAILED.en, undefined, expect.anything());
    expect(buttons()).toEqual(["common.cancel", "common.retry"]);
    answers("common.retry");
    await expect.poll(() => server.equipment.frame).toEqual(dune);
    expect(alerts).toHaveBeenCalledOnce();
  });

  it("is not offered again when the server said no", async () => {
    const comes = await goesOn(refused(422, "not_owned"));
    await comes();
    expect(alerts).toHaveBeenCalledExactlyOnceWith("Error", undefined, expect.anything());
    expect(buttons()).toEqual(["common.close"]);
  });

  it("is no news once it arrived, nor for somebody who has signed out", async () => {
    const arrives = await goesOn("lost");
    await arrives();
    expect(server.equipment.frame).toEqual(dune);
    await player.arrives({ things: [dune] });
    const fails = await goesOn("deaf");
    server.signedIn = false;
    await fails();
    expect(alerts).not.toHaveBeenCalled();
  });

  it("is told to nobody else who has signed in here since, and nothing is asked for them", async () => {
    const fails = await goesOn("deaf");
    await player.arrives({ id: "other", things: [dune] });
    await fails();
    expect(alerts).not.toHaveBeenCalled();
    expect(server.asked).toEqual([]);
    expect(server.equipment.frame).toBeNull();
  });

  it("is not saved for somebody else who presses the button of an old question", async () => {
    const fails = await goesOn("deaf");
    await fails();
    const again = alerts.mock.lastCall?.[2]?.at(-1)?.onPress;
    await player.arrives({ id: "other", things: [dune] });
    again?.();
    expect(again).toBeDefined();
    expect(server.asked).toEqual([]);
  });

  it("is no news once something newer has its place, and only the rest of it is offered again", async () => {
    const frame = await goesOn("deaf");
    const both = await goesOn("deaf", { ...DUNE, titleId: scout.id });
    const own = await page();
    await own.saves({ frameId: star.id });
    await frame();
    expect(alerts).not.toHaveBeenCalled();
    await both();
    expect(alerts).toHaveBeenCalledOnce();
    answers("common.retry");
    await expect.poll(() => server.equipment.title).toEqual(scout);
    expect(server.equipment.frame).toEqual(star);
    await own.leaves();
  });
});
