import type { OwnEvent } from "@questify/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { reach } from "#src/api/reach.ts";

type Page = Readonly<{ events: readonly OwnEvent[]; nextCursor: string | null }>;
const pages = vi.hoisted(() => ({ fetch: vi.fn<() => Promise<unknown>>() }));
vi.mock("#src/api/app-session.ts", () => ({ api: { session: {} } }));
vi.mock("#src/questify/questify-api.ts", () => ({ fetchEventPage: pages.fetch }));

const { useEventPages, useRead } = await import("#src/questify/use-read.ts");

beforeEach(() => {
  holdClock();
  screen.shown();
  reach.report(true);
  pages.fetch.mockReset();
});
afterEach(() => void vi.useRealTimers());

/** A server whose answers arrive when the test says so, in any order. */
function server() {
  const asked: ((answer: string | null) => void)[] = [];
  const load = vi.fn(
    () =>
      new Promise<string | null>((resolve) => {
        asked.push(resolve);
      }),
  );
  return { load, answer: (nth: number, body: string | null) => () => asked[nth]?.(body) };
}

const connectionReturns = () => {
  reach.report(false);
  reach.report(true);
};

describe("useRead", () => {
  it("keeps the last good answer when a later read fails, and says that it failed", async () => {
    const { load, answer } = server();
    const hook = await runHook(() => useRead(load, []));
    expect(hook.now()).toMatchObject({ data: null, failed: false });
    await hook.does(answer(0, "first"));
    await hook.does(screen.covered);
    await hook.does(screen.shown);
    await hook.does(answer(1, null));
    expect(hook.now()).toMatchObject({ data: "first", failed: true });
    await hook.leaves();
  });

  it("drops an answer that a newer read has overtaken", async () => {
    const { load, answer } = server();
    const reason = { version: 1 };
    const hook = await runHook(() => useRead(load, [reason.version]));
    reason.version = 2;
    await hook.draws();
    await hook.does(answer(1, "new"));
    await hook.does(answer(0, "old"));
    expect(hook.now().data).toBe("new");
    await hook.leaves();
  });

  it("reads again on focus, in front and with the connection, and only while it is looked at", async () => {
    const { load, answer } = server();
    const hook = await runHook(() => useRead(load, []));
    await hook.does(answer(0, "one"));
    await hook.does(screen.back);
    await hook.does(answer(1, "two"));
    await hook.does(connectionReturns);
    await hook.does(answer(2, "three"));
    expect(load).toHaveBeenCalledTimes(3);
    await hook.does(screen.covered);
    await hook.does(connectionReturns);
    expect(load).toHaveBeenCalledTimes(3);
    await hook.does(screen.shown);
    expect(load).toHaveBeenCalledTimes(4);
    await hook.leaves();
  });

  it("does not throw away the read that brought the connection back", async () => {
    const { load, answer } = server();
    const hook = await runHook(() => useRead(load, []));
    await hook.does(connectionReturns);
    expect(load).toHaveBeenCalledTimes(1);
    await hook.does(answer(0, "here"));
    expect(hook.now().data).toBe("here");
    await hook.leaves();
  });

  it("shows what a person asked for: the button waits for a retry, the page turns for a pull", async () => {
    const { load, answer } = server();
    const hook = await runHook(() => useRead(load, []));
    await hook.does(answer(0, null));
    await hook.does(() => hook.now().retry());
    expect(hook.now()).toMatchObject({ failed: true, retrying: true, pulling: false });
    await hook.does(answer(1, "here"));
    expect(hook.now()).toMatchObject({ data: "here", failed: false, retrying: false });
    await hook.does(() => hook.now().pull());
    expect(hook.now()).toMatchObject({ retrying: false, pulling: true });
    await hook.does(answer(2, null));
    expect(hook.now()).toMatchObject({ data: "here", pulling: false });
    await hook.leaves();
  });

  it("counts a loader that breaks as a failed read", async () => {
    const hook = await runHook(() => useRead(() => Promise.reject(new Error("broke")), []));
    expect(hook.now()).toMatchObject({ data: null, failed: true, retrying: false });
    await hook.leaves();
  });
});

const event = (eventId: string) => ({ eventId }) as OwnEvent;
const page = (ids: string, nextCursor: string | null): Page => ({
  events: ids.split("").map(event),
  nextCursor,
});
const idsOf = (rows: readonly OwnEvent[] | null) => rows?.map((row) => row.eventId).join("");

describe("useEventPages", () => {
  it("keeps the pages a person has opened when the list reads again and nothing changed", async () => {
    pages.fetch.mockResolvedValueOnce(page("ab", "2")).mockResolvedValueOnce(page("cd", null));
    const hook = await runHook(() => useEventPages(false, []));
    await hook.does(() => hook.now().more?.());
    expect(idsOf(hook.now().rows)).toBe("abcd");
    pages.fetch.mockResolvedValueOnce(page("ab", "2"));
    await hook.does(screen.back);
    expect(idsOf(hook.now().rows)).toBe("abcd");
    expect(hook.now().more).toBeNull();
    pages.fetch.mockResolvedValueOnce(page("na", "9"));
    await hook.does(screen.back);
    expect(idsOf(hook.now().rows)).toBe("na");
    expect(hook.now().more).not.toBeNull();
    await hook.leaves();
  });
});
