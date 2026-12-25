import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createSounds, CUES, resultTone } from "#src/platform/sound.ts";

describe("opt-in feedback", () => {
  it("starts quiet and honors a more recent switch even when storage is slow", async () => {
    const store = { getItem: vi.fn(async () => "1"), setItem: vi.fn(async () => {}) };
    const play = vi.fn();
    const sound = createSounds(play);
    const subscriber = vi.fn();
    const off = sound.subscribe(subscriber);
    sound.cue("tap");
    const loading = sound.restore(store);
    sound.change(store, false);
    await loading;
    expect(play).not.toHaveBeenCalled();
    expect(sound.enabled()).toBe(false);
    off();
    sound.change(store, true);
    sound.cue("tap");
    expect(subscriber).toHaveBeenCalledTimes(1);
    expect(play.mock.calls).toEqual([["turn"], ["tap"]]);
    expect(store.setItem).toHaveBeenLastCalledWith("questify.effectSounds", "1");
  });
  it("recovers a preference on reload, and never needs a working output device", async () => {
    const sound = createSounds(() => {
      throw Error("Unavailable");
    });
    await sound.restore({ getItem: async () => "1", setItem: async () => {} });
    expect(sound.enabled()).toBe(true);
    expect(() => sound.cue("win")).not.toThrow();
    expect([resultTone("green"), resultTone("orange"), resultTone("red")]).toEqual([
      "pass",
      "warn",
      "error",
    ]);
  });
  it("lets another switch have its own place, its own default and its own first sound", async () => {
    const play = vi.fn();
    const kept = {
      getItem: vi.fn(async () => null as string | null),
      setItem: vi.fn(async () => {}),
    };
    const sound = createSounds(play, { key: "another", on: true, sample: "pass" });
    expect(sound.enabled()).toBe(true);
    await sound.restore(kept);
    expect(kept.getItem).toHaveBeenCalledExactlyOnceWith("another");
    expect(sound.enabled()).toBe(true);
    kept.getItem.mockResolvedValueOnce("0");
    await sound.restore(kept);
    expect(sound.enabled()).toBe(false);
    sound.change(kept, true);
    expect(kept.setItem).toHaveBeenCalledExactlyOnceWith("another", "1");
    expect(play).toHaveBeenCalledExactlyOnceWith("pass");
  });
  it("has one file for each cue", () => {
    const files = readdirSync(join(import.meta.dirname, "../../assets/sounds"));
    expect(files.toSorted()).toEqual(CUES.map((cue) => `${cue}.wav`).toSorted());
  });
});
