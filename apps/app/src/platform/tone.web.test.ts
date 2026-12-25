import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("#src/platform/cue-files.ts", () => ({
  cueFile: (cue: string) => (cue === "tap" ? { uri: `/play/${cue}.wav` } : `/play/${cue}.wav`),
}));

const started = vi.fn();
const speaker = { currentTime: 0 };

class FakeContext {
  destination = "speakers";
  state = "running";
  get currentTime() {
    return speaker.currentTime;
  }
  resume = async () => {};
  decodeAudioData = async (bytes: ArrayBuffer) => new TextDecoder().decode(bytes);
  createBufferSource = () => {
    const source = { buffer: null as unknown, connect: () => {}, start: () => {} };
    source.start = () => started(source.buffer);
    return source;
  };
}

const answer = (url: string) =>
  ({ ok: true, arrayBuffer: async () => new TextEncoder().encode(url).buffer }) as Response;

const freshPlayer = async () => {
  vi.resetModules();
  return (await import("#src/platform/tone.web.ts")).playTone;
};

describe("sounds in a browser", () => {
  beforeEach(() => {
    speaker.currentTime = 0;
    started.mockClear();
    vi.stubGlobal("AudioContext", FakeContext);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => answer(url)),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("plays the phone's own files, fetches each one once and the seal ahead of time", async () => {
    const play = await freshPlayer();
    await play("tap");
    await play("tap");
    await play("win");
    expect(started.mock.calls).toEqual([["/play/tap.wav"], ["/play/tap.wav"], ["/play/win.wav"]]);
    expect(vi.mocked(fetch).mock.calls).toEqual([["/play/tap.wav"], ["/play/win.wav"]]);
  });

  it("stays silent when the file comes after the moment it belongs to", async () => {
    const play = await freshPlayer();
    vi.mocked(fetch).mockImplementation(async (url) => {
      speaker.currentTime += 1;
      return answer(String(url));
    });
    await play("coins");
    expect(started).not.toHaveBeenCalled();
  });

  it("tries a file again after a lost connection, and says nothing without Web Audio", async () => {
    const play = await freshPlayer();
    vi.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
    await expect(play("turn")).rejects.toThrow("offline");
    await play("turn");
    expect(started).toHaveBeenCalledExactlyOnceWith("/play/turn.wav");
    vi.stubGlobal("AudioContext", undefined);
    await expect(play("turn")).resolves.toBeUndefined();
  });
});
