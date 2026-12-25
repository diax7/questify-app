import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createReach } from "#src/api/reach.ts";
import { askAgainMs, watchWayBack } from "#src/api/way-back.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Told = (there: boolean) => void;

/** The app with its connection, its place on the phone and its question all in the test's hands. */
function app({ answers = false }: { answers?: boolean } = {}) {
  const reach = createReach();
  const place = { here: true, tell: undefined as Told | undefined };
  const network: { tell?: Told } = {};
  const left = vi.fn();
  const world = { answers };
  const ask = vi.fn(async () => reach.report(world.answers));
  const stop = watchWayBack({
    reach,
    ask,
    front: {
      here: () => place.here,
      onChange: (listener) => {
        place.tell = listener;
        return left;
      },
    },
    onNetwork: (listener) => {
      network.tell = listener;
      return left;
    },
    random: () => 0.5,
  });
  const go = (here: boolean) => {
    place.here = here;
    place.tell?.(here);
  };
  return { reach, ask, stop, left, world, go, network: (there: boolean) => network.tell?.(there) };
}

describe("the way back to the server", () => {
  it("is asked for every nine to eleven seconds, spread over a hall", () => {
    expect([askAgainMs(() => 0), askAgainMs(() => 1)]).toEqual([9_000, 11_000]);
  });

  it("asks only while the last call was lost, and stops at the first answer", async () => {
    const { reach, ask, world } = app();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(ask).not.toHaveBeenCalled();
    reach.report(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(ask).toHaveBeenCalledTimes(1);
    world.answers = true;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(reach.lastFailed()).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("forgets its question when another call gets through first", async () => {
    const { reach, ask } = app();
    reach.report(false);
    await vi.advanceTimersByTimeAsync(9_000);
    reach.report(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(ask).not.toHaveBeenCalled();
  });

  it("rests while the app is away and asks soon when a person comes back to it", async () => {
    const { reach, ask, go } = app();
    reach.report(false);
    go(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(ask).not.toHaveBeenCalled();
    go(true);
    await vi.advanceTimersByTimeAsync(750);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("believes the browser about a lost network and asks soon when it finds one", async () => {
    const { reach, ask, world, network } = app();
    network(false);
    expect(reach.offline()).toBe(true);
    world.answers = true;
    network(true);
    await vi.advanceTimersByTimeAsync(750);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(reach.offline()).toBe(false);
  });

  it("never asks twice at once, goes on after a question that broke, and ends with the app", async () => {
    const { reach, ask, stop, left, go } = app();
    const hanging: { end?: () => void } = {};
    ask.mockImplementationOnce(
      () =>
        new Promise((_, fail) => {
          hanging.end = () => fail(new Error("cut"));
        }),
    );
    reach.report(false);
    await vi.advanceTimersByTimeAsync(10_000);
    go(true);
    reach.report(false);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(ask).toHaveBeenCalledTimes(1);
    hanging.end?.();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(ask).toHaveBeenCalledTimes(2);
    stop();
    expect(left).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(ask).toHaveBeenCalledTimes(2);
  });
});
