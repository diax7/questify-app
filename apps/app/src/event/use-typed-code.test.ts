import { runHook } from "#src/testing/run-hook.ts";
import type { TextInput } from "react-native";
import { describe, expect, it, vi } from "vitest";
import type { Refused } from "#src/event/outcome-text.ts";
import { useBackInBox, useTyped } from "#src/event/use-typed-code.ts";

const nothing = () => undefined;

describe("what is typed into the box of a quest's code", () => {
  it("says that a letter was not taken, until one is", async () => {
    const box = await runHook(() => useTyped(nothing));
    await box.does(() => box.now().edit("م"));
    expect(box.now()).toMatchObject({ code: "", other: true });
    await box.does(() => box.now().edit("م"));
    expect(box.now()).toMatchObject({ code: "", other: true });
    await box.does(() => box.now().edit("G"));
    expect(box.now()).toMatchObject({ code: "G", other: false });
    await box.does(() => box.now().edit("Gé"));
    expect(box.now()).toMatchObject({ code: "G", other: true });
    // The box is given back what it holds, which is not a letter that was typed.
    await box.does(() => box.now().edit("G"));
    expect(box.now()).toMatchObject({ code: "G", other: true });
  });

  it("leaves a space or a dash out without a word, and takes Arabic digits", async () => {
    const box = await runHook(() => useTyped(nothing));
    await box.does(() => box.now().edit("GL-OW ٤٢"));
    expect(box.now()).toMatchObject({ code: "GLOW٤٢", other: false });
    await box.does(() => box.now().edit("A".repeat(40)));
    expect(box.now().code).toHaveLength(32);
  });

  it("forgets what was wrong only when the code changes", async () => {
    const onNew = vi.fn();
    const box = await runHook(() => useTyped(onNew));
    await box.does(() => box.now().edit("م"));
    expect(onNew).not.toHaveBeenCalled();
    await box.does(() => box.now().edit("G"));
    expect(onNew).toHaveBeenCalledTimes(1);
  });
});

describe("the box after an answer", () => {
  it("has the focus again after each wrong code, once it can be written in, and after nothing else", async () => {
    const focus = vi.fn();
    const is: { refused: Refused | null; busy: boolean } = { refused: null, busy: false };
    const page = await runHook(() => {
      const box = useBackInBox(is.refused, is.busy);
      box.current = { focus } as unknown as TextInput;
    });
    Object.assign(is, { refused: { kind: "wrong_code", problem: null }, busy: true });
    await page.draws();
    expect(focus).not.toHaveBeenCalled();
    is.busy = false;
    await page.draws();
    await page.draws();
    expect(focus).toHaveBeenCalledTimes(1);
    is.refused = { kind: "wrong_code", problem: null };
    await page.draws();
    expect(focus).toHaveBeenCalledTimes(2);
    is.refused = { kind: "limit" };
    await page.draws();
    expect(focus).toHaveBeenCalledTimes(2);
  });
});
