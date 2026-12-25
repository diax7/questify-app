import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTone, type Audio } from "#src/platform/tone-player.ts";

vi.mock("#src/platform/cue-files.ts", () => ({ cueFile: (cue: string) => cue }));

const ANSWERS = ["pass", "warn", "error"] as const;
const heard = vi.fn();
const setMode = vi.fn(async () => undefined);
const made = vi.fn();
const audio = {
  setAudioModeAsync: setMode,
  createAudioPlayer: (file: unknown) => {
    made(file);
    return { play: () => heard(file), seekTo: async (at: number) => void heard(`${file}@${at}`) };
  },
} as unknown as Audio;

beforeEach(() => vi.clearAllMocks());

describe("the phone's sounds", () => {
  it("prepares nothing before the first one, stays quiet on a silent phone and keeps its players", async () => {
    const tone = createTone(() => audio);
    expect(setMode).not.toHaveBeenCalled();
    await tone.playTone("tap");
    await tone.playTone("tap");
    expect(setMode).toHaveBeenCalledTimes(1);
    expect(setMode).toHaveBeenCalledWith(expect.objectContaining({ playsInSilentMode: false }));
    expect(made).toHaveBeenCalledTimes(1);
    expect(heard.mock.calls).toEqual([["tap"], ["tap@0"], ["tap"]]);
  });

  it("asks the phone again after it refused once, and is silent in a build without sound", async () => {
    const tone = createTone(() => audio);
    setMode.mockRejectedValueOnce(new Error("busy"));
    await expect(tone.playTone("tap")).rejects.toThrow("busy");
    await tone.playTone("tap");
    expect(heard).toHaveBeenCalledExactlyOnceWith("tap");
    await expect(createTone(() => undefined).playTone("tap")).resolves.toBeUndefined();
  });
});

describe("while an operator works", () => {
  it("rings the answers on a silent phone, from players made ahead, and lets the app's own sounds rest", async () => {
    const tone = createTone(() => audio);
    await tone.workAloud(true, ANSWERS);
    expect(setMode).toHaveBeenLastCalledWith(expect.objectContaining({ playsInSilentMode: true }));
    expect(made.mock.calls).toEqual([["pass"], ["warn"], ["error"]]);
    expect(heard).not.toHaveBeenCalled();
    await tone.playTone("tap");
    expect(heard).not.toHaveBeenCalled();
    await tone.playAnswer("pass");
    expect(heard).toHaveBeenLastCalledWith("pass");
    expect(made).toHaveBeenCalledTimes(3);
  });

  it("gives the phone back on leaving, and does nothing twice", async () => {
    const tone = createTone(() => audio);
    await tone.workAloud(false, ANSWERS);
    expect(setMode).not.toHaveBeenCalled();
    await tone.workAloud(true, ANSWERS);
    await tone.workAloud(true, ANSWERS);
    await tone.workAloud(false, ANSWERS);
    expect(setMode).toHaveBeenCalledTimes(2);
    expect(setMode).toHaveBeenLastCalledWith(expect.objectContaining({ playsInSilentMode: false }));
    await tone.playTone("tap");
    expect(heard).toHaveBeenLastCalledWith("tap");
  });

  it("works without sound in an older build", async () => {
    await expect(createTone(() => undefined).workAloud(true, ANSWERS)).resolves.toBeUndefined();
  });
});
