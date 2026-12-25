import { router, screen } from "#src/testing/screen.ts";
import { player, server } from "#src/testing/own-player.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { MESSAGES } from "@questify/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { useNameEdit } from "#src/screens/use-name-edit.ts";
import { refused } from "#src/testing/answers.ts";

/** The page of a player called "sara", who writes this. */
async function page(name: string) {
  const hook = await runHook(() => useNameEdit(player.use()));
  await hook.does(() => hook.now().write(name));
  return { ...hook, saves: () => hook.does(() => hook.now().save()) };
}

beforeEach(async () => {
  router.back.mockClear();
  router.replace.mockClear();
  router.canGoBack.mockReturnValue(true);
  screen.shown();
  await player.arrives();
});

describe("a new name", () => {
  it("is saved, and the page goes back to the profile", async () => {
    const edit = await page(" layan ");
    expect(edit.now()).toMatchObject({ fits: true, ready: true, changed: true });
    await edit.saves();
    expect(server.username).toBe("layan");
    expect(edit.now()).toMatchObject({ changed: false, busy: false, problem: null });
    expect(router.back).toHaveBeenCalledOnce();
    await edit.leaves();
  });

  it("does the same when only the answer got lost, on a page that was opened from a link too", async () => {
    router.canGoBack.mockReturnValue(false);
    server.saves = "lost";
    const edit = await page("layan");
    await edit.saves();
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledExactlyOnceWith("/profile");
    await edit.leaves();
  });

  it("still says until when it would stay while it is on its way", async () => {
    const comes: (() => void)[] = [];
    server.after = new Promise<void>((done) => comes.push(done));
    const edit = await page("layan");
    await edit.saves();
    expect(edit.now()).toMatchObject({ busy: true, fits: true, ready: false });
    await edit.does(() => comes[0]?.());
    expect(edit.now()).toMatchObject({ busy: false, fits: false, allowed: false });
    await edit.leaves();
  });

  it("closes no other page that was opened over it meanwhile", async () => {
    const edit = await page("layan");
    screen.covered();
    await edit.saves();
    expect(router.back).not.toHaveBeenCalled();
    await edit.does(screen.shown);
    expect(router.back).toHaveBeenCalledOnce();
    await edit.leaves();
  });

  it("is told why it was refused, until another one is written", async () => {
    server.saves = refused(409, "username_taken");
    const edit = await page("layan");
    await edit.saves();
    expect(edit.now()).toMatchObject({ problem: { en: "Error" }, ready: true, changed: true });
    server.saves = "deaf";
    await edit.saves();
    expect(edit.now().problem).toEqual(MESSAGES["profile.saveFailed"]);
    await edit.does(() => edit.now().write("layan2"));
    expect(edit.now().problem).toBeNull();
    expect(router.back).not.toHaveBeenCalled();
    await edit.leaves();
  });
});

it("gives way in its field to the one that was saved, when that is known only later", async () => {
  Object.assign(server, { saves: "lost", reads: false });
  const edit = await page("layan");
  await edit.saves();
  await edit.does(() => edit.now().write("layan2"));
  server.reads = true;
  await edit.does(player.comesBack);
  expect(edit.now()).toMatchObject({ name: "layan", allowed: false, fits: false, changed: false });
  expect(router.back).not.toHaveBeenCalled();
  await edit.leaves();
});

describe("a name that is no change", () => {
  it.each(["sara", " sara ", "  "])("is not sent: %j", async (name) => {
    const edit = await page(name);
    expect(edit.now()).toMatchObject({ fits: false, ready: false });
    await edit.saves();
    expect(server.asked).toEqual([]);
    await edit.leaves();
  });

  it("nor one of a player who has to wait with it", async () => {
    await player.arrives({ open: false });
    const edit = await page("layan");
    expect(edit.now()).toMatchObject({
      allowed: false,
      fits: false,
      ready: false,
      changed: false,
    });
    await edit.saves();
    expect(server.asked).toEqual([]);
    await edit.leaves();
  });
});
