import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { aHome } from "#src/testing/home.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Home, HomeAnswer } from "#src/event/home-api.ts";

const phone = vi.hoisted(() => ({
  read: vi.fn<() => Promise<unknown>>(),
  kept: undefined as unknown,
  listed: undefined as unknown,
}));
vi.mock("#src/api/app-session.ts", () => ({ api: { session: {} }, keyValueStore: {} }));
vi.mock("#src/api/reach.ts", () => ({ reach: { onReturn: () => () => undefined } }));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ events: phone.listed === undefined ? undefined : [phone.listed] }),
}));
vi.mock("#src/event/home-api.ts", () => ({ fetchHome: phone.read }));
vi.mock("#src/event/kept-homes.ts", () => ({ keepHome: vi.fn() }));
vi.mock("#src/event/use-help.ts", () => ({ useKeptHome: () => phone.kept ?? null }));

const { RUNS_ON_MS, resultsOf, useResults } = await import("#src/climb/use-results.ts");

const NOW = Date.parse("2026-12-26T20:00:00Z");
/** An hour of the same evening. */
const at = (hour: number) => `2026-12-26T${hour}:00:00Z`;
const { event } = aHome(0) as unknown as Home;
const homeAt = (
  statusNow: string,
  { finale = null, end = 21 }: { finale?: Home["finale"]; end?: number } = {},
) => ({ event: { ...event, statusNow, endsAt: at(end) }, finale, rankingOn: true }) as Home;
const OUT = { finale: { place: 3 } };

const says = (home: Home | null) =>
  phone.read.mockResolvedValue(
    (home === null ? { kind: "network" } : { kind: "home", home }) satisfies HomeAnswer,
  );
let leave: () => Promise<void> = async () => undefined;
/** Opens the page with what the list of the player's events says of this one. */
const open = async (statusNow?: string, end = 21) => {
  phone.listed = statusNow === undefined ? undefined : { id: "fair", statusNow, endsAt: at(end) };
  const page = await runHook(() => useResults("fair"));
  leave = page.leaves;
  return page;
};

beforeEach(() => {
  holdClock();
  vi.setSystemTime(NOW);
  screen.shown();
  screen.back();
  phone.kept = undefined;
  phone.read.mockReset();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("whether the places can be shown", () => {
  it("is no question while the event runs: Home is asked at the start and then once a minute", async () => {
    says(homeAt("live"));
    const page = await open("live");
    expect(page.now()).toMatchObject({ status: "live", results: "shown" });
    await page.does(() => page.now().again());
    expect(phone.read).toHaveBeenCalledTimes(1);
    await page.does(() => vi.advanceTimersByTime(RUNS_ON_MS));
    await page.does(() => page.now().again());
    expect(phone.read).toHaveBeenCalledTimes(2);
  });

  it("does not keep the ranking of a running event waiting for Home", async () => {
    phone.read.mockReturnValue(new Promise(() => undefined));
    const page = await open("live");
    await page.does(() => vi.advanceTimersByTime(RUNS_ON_MS));
    let done = false;
    await page.does(() =>
      page
        .now()
        .again()
        .then(() => (done = true)),
    );
    expect(done).toBe(true);
  });

  it("is a question once the event was ended before its time, also when only Home knows of it", async () => {
    says(homeAt("ended", { end: 20 }));
    const page = await open("live");
    expect(page.now()).toMatchObject({ status: "over", results: "soon" });
  });

  it("is a question at once when this phone has seen that end already", async () => {
    phone.kept = homeAt("ended", { end: 20 });
    phone.read.mockReturnValue(new Promise(() => undefined));
    const page = await open("live");
    expect(page.now()).toMatchObject({ status: "over", results: "unknown" });
  });

  it("is none when the end was moved to a later time", async () => {
    says(homeAt("live", { end: 22 }));
    const page = await open("live", 19);
    expect(page.now()).toMatchObject({ status: "live", results: "shown" });
  });

  it("is answered by Home after the end: not until the results are out, and then for good", async () => {
    says(homeAt("ended"));
    const page = await open("ended");
    expect(page.now().results).toBe("soon");
    says(homeAt("ended", OUT));
    await page.does(() => page.now().again());
    expect(page.now().results).toBe("shown");
    const asked = phone.read.mock.calls.length;
    await page.does(() => page.now().again());
    expect(phone.read.mock.calls.length).toBe(asked);
  });

  it("is said at once by what the phone saw last when the results were out then", async () => {
    phone.kept = homeAt("ended", OUT);
    const page = await open("ended");
    expect(page.now().results).toBe("shown");
    expect(phone.read).not.toHaveBeenCalled();
  });

  it("waits for the server otherwise, and goes by the phone only when nobody answers", async () => {
    phone.kept = homeAt("ended");
    let answer: ((given: HomeAnswer) => void) | undefined;
    phone.read.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const page = await open("ended");
    expect(page.now().results).toBe("unknown");
    await page.does(() => answer?.({ kind: "network" }));
    expect(page.now().results).toBe("soon");
  });

  it("is not guessed when neither the phone nor the server knows", async () => {
    says(null);
    const page = await open();
    expect(page.now()).toMatchObject({ status: undefined, results: "failed" });
  });

  it("goes by the clock when Home was read a moment before the end", async () => {
    says(homeAt("live", { end: 20 }));
    const page = await open("live", 20);
    expect(page.now()).toMatchObject({ status: "over", results: "soon" });
  });

  it("is none in an event without a ranking: nothing is promised there", () => {
    expect(resultsOf("over", { finale: null, rankingOn: false }, false)).toBe("shown");
    expect(resultsOf("over", { finale: null, rankingOn: true }, false)).toBe("soon");
  });
});
