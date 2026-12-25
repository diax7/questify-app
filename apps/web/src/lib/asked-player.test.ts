import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askForPlayer, onAskedPlayer } from "#src/lib/asked-player.ts";

const SARA = { by: "username", q: "sara" } as const;
const PHONE = { by: "phone", q: "0512345678" } as const;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", new EventTarget());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a player asked for in the console's menu", () => {
  it("waits for the Players page and is taken once", () => {
    const find = vi.fn();
    askForPlayer(SARA);
    onAskedPlayer(find)();
    onAskedPlayer(find)();
    expect(find.mock.calls).toEqual([[SARA]]);
  });

  it("reaches the page that is already open, until it closes", () => {
    const find = vi.fn();
    const stop = onAskedPlayer(find);
    askForPlayer(SARA);
    askForPlayer(PHONE);
    stop();
    askForPlayer(SARA);
    expect(find.mock.calls).toEqual([[SARA], [PHONE]]);
  });

  it("is forgotten when nobody comes for it within a minute", () => {
    const find = vi.fn();
    askForPlayer(PHONE);
    vi.advanceTimersByTime(60_000);
    onAskedPlayer(find)();
    expect(find).not.toHaveBeenCalled();
  });
});
