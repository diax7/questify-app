import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryHistory } from "#src/platform/browser-steps.ts";

type Entry = Readonly<{ state: unknown; path: string }>;
type State = Parameters<ReturnType<typeof createMemoryHistory>["push"]>[0]["state"];
const NO_STATE = {} as State;

/** A tab whose browser takes `slow` milliseconds for a step back or forward; undefined: it never answers. */
function tab(slow: () => number | undefined) {
  const entries: Entry[] = [{ state: null, path: "/" }];
  let at = 0;
  const events = new EventTarget();
  const history = {
    get state() {
      return entries[at]?.state;
    },
    pushState: (state: unknown, _title: string, path: string) => {
      entries.splice(at + 1, Infinity, { state, path });
      at += 1;
    },
    replaceState: (state: unknown, _title: string, path: string) => {
      entries[at] = { state, path };
    },
    go: (n: number) => {
      const wait = slow();
      if (wait === undefined) return;
      setTimeout(() => {
        at += n;
        events.dispatchEvent(new Event("popstate"));
      }, wait);
    },
  };
  vi.stubGlobal("location", { hash: "" });
  const listeners = {
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  };
  vi.stubGlobal("window", { history, document: { title: "Questify" }, ...listeners });
  for (const [name, does] of Object.entries(listeners)) vi.stubGlobal(name, does);
  return { history, path: () => entries[at]?.path };
}

/** The router's history two pages deep, and how often it was told of the browser's own Back. */
function twoPagesDeep(slow: () => number | undefined) {
  const browser = tab(slow);
  const steps = createMemoryHistory();
  const byBrowser = vi.fn<() => void>();
  const leave = steps.listen(byBrowser);
  steps.replace({ path: "/join/LANTERN", state: NO_STATE });
  steps.push({ path: "/sign-in", state: NO_STATE });
  return { browser, steps, byBrowser, leave };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a step back inside the app", () => {
  it.each([5, 99, 130, 900])("is the app's own when the browser takes %i ms", async (ms) => {
    const { browser, steps, byBrowser } = twoPagesDeep(() => ms);
    const made = vi.fn<() => void>();
    void steps.go(-1)?.then(made);
    await vi.advanceTimersByTimeAsync(ms - 1);
    expect(made).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect([made.mock.calls.length, byBrowser.mock.calls.length]).toEqual([1, 0]);
    // What the router writes next stands on the page that was returned to, and not on the one that was left.
    steps.replace({ path: "/join/LANTERN?via=code", state: NO_STATE });
    expect([browser.path(), steps.index, steps.get(0)?.path, steps.get(1)?.path]).toEqual([
      "/join/LANTERN?via=code",
      0,
      "/join/LANTERN?via=code",
      "/sign-in",
    ]);
  });

  it("leaves the browser's own Back to the router, before it and after it", async () => {
    const { browser, steps, byBrowser, leave } = twoPagesDeep(() => 130);
    browser.history.go(-1);
    await vi.advanceTimersByTimeAsync(130);
    expect(byBrowser).toHaveBeenCalledTimes(1);
    browser.history.go(1);
    await vi.advanceTimersByTimeAsync(130);
    void steps.go(-1);
    await vi.advanceTimersByTimeAsync(130);
    expect(byBrowser).toHaveBeenCalledTimes(2);
    browser.history.go(1);
    await vi.advanceTimersByTimeAsync(130);
    expect(byBrowser).toHaveBeenCalledTimes(3);
    leave();
    browser.history.go(-1);
    await vi.advanceTimersByTimeAsync(130);
    expect(byBrowser).toHaveBeenCalledTimes(3);
  });

  it("is given up when the browser never answers, and goes nowhere from the first page", async () => {
    const answers: { ms: number | undefined } = { ms: undefined };
    const { browser, steps, byBrowser } = twoPagesDeep(() => answers.ms);
    const made = vi.fn<() => void>();
    void steps.go(-1)?.then(made);
    await vi.advanceTimersByTimeAsync(2000);
    expect(made).toHaveBeenCalledTimes(1);
    answers.ms = 10;
    browser.history.go(-1);
    await vi.advanceTimersByTimeAsync(10);
    expect(byBrowser).toHaveBeenCalledTimes(1);
    expect(steps.go(-1)).toBeUndefined();
  });
});
