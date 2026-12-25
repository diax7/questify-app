import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdClock } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";

const words = vi.hoisted(() => ({ language: "en" }));
vi.mock("#src/i18n/provider.tsx", () => ({ useI18n: () => words }));

const { useRefusal } = await import("#src/event/use-refusal.ts");

const passes = (seconds: number) => () => vi.advanceTimersByTimeAsync(seconds * 1000);
const tooMany = (seconds: number | null) => ({ kind: "wait", seconds }) as const;

beforeEach(() => {
  holdClock();
  words.language = "en";
});
afterEach(() => {
  vi.useRealTimers();
});

describe("an answer that was refused", () => {
  it("is said until what was answered changes", async () => {
    const form = await runHook(useRefusal);
    const wrong = { kind: "wrong_code", problem: null } as const;
    await form.does(() => form.now().refuse(wrong));
    expect(form.now()).toMatchObject({ refused: wrong, wait: null });
    await form.does(() => form.now().refuse(null));
    expect(form.now()).toMatchObject({ refused: null, wait: null });
    await form.leaves();
  });

  it("counts down after too many tries, also while another code is typed, and then lets go by itself", async () => {
    const form = await runHook(useRefusal);
    await form.does(() => form.now().refuse(tooMany(240)));
    expect(form.now()).toMatchObject({ refused: null, wait: "4 minutes" });
    await form.does(() => form.now().refuse(null));
    await form.does(passes(61));
    expect(form.now().wait).toBe("3 minutes");
    await form.does(passes(178));
    expect(form.now().wait).toBe("1 minute");
    await form.does(passes(1));
    expect(form.now()).toMatchObject({ refused: null, wait: null });
    await form.leaves();
  });

  it("says the time after «بعد» as Arabic does", async () => {
    words.language = "ar";
    const form = await runHook(useRefusal);
    await form.does(() => form.now().refuse(tooMany(90)));
    expect(form.now().wait).toBe("دقيقتين");
    await form.leaves();
  });

  it("holds nobody back when the server did not say for how long", async () => {
    const form = await runHook(useRefusal);
    await form.does(() => form.now().refuse(tooMany(null)));
    expect(form.now()).toMatchObject({ refused: tooMany(null), wait: null });
    await form.leaves();
  });
});
