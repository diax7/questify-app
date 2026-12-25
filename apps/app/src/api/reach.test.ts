import { describe, expect, it, vi } from "vitest";
import { createClient, type ApiResult } from "#src/api/client.ts";
import { createReach } from "#src/api/reach.ts";

describe("createReach", () => {
  it("says offline only after two lost calls in a row, and ends with any answer", () => {
    const reach = createReach();
    expect([reach.lastFailed(), reach.offline()]).toEqual([false, false]);
    reach.report(false);
    expect([reach.lastFailed(), reach.offline()]).toEqual([true, false]);
    reach.report(false);
    expect(reach.offline()).toBe(true);
    reach.report(true);
    expect([reach.lastFailed(), reach.offline()]).toEqual([false, false]);
  });

  it("tells its listeners only when something changed", () => {
    const reach = createReach();
    const told = vi.fn();
    const leave = reach.subscribe(told);
    reach.report(true);
    expect(told).not.toHaveBeenCalled();
    reach.report(false);
    reach.report(false);
    reach.report(false);
    expect(told).toHaveBeenCalledTimes(2);
    leave();
    reach.report(true);
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("believes a browser that says there is no network, without a lost call", () => {
    const reach = createReach();
    reach.network(false);
    expect([reach.lastFailed(), reach.justFailed(), reach.offline()]).toEqual([true, true, true]);
  });

  it("does not take an answer that was on its way for the connection's return", () => {
    const clock = { now: 10_000 };
    const reach = createReach(() => clock.now);
    reach.network(false);
    clock.now += 1_499;
    reach.report(true);
    expect(reach.offline()).toBe(true);
    clock.now += 1;
    reach.report(true);
    expect(reach.offline()).toBe(false);
    // A network that is back this quickly is believed at the first answer.
    reach.network(false);
    reach.network(true);
    expect(reach.offline()).toBe(true);
    reach.report(true);
    expect(reach.offline()).toBe(false);
  });

  it("remembers for a moment that a call was lost, though another one got through right after it", () => {
    const clock = { now: 10_000 };
    const reach = createReach(() => clock.now);
    expect(reach.justFailed()).toBe(false);
    reach.report(false);
    reach.report(true);
    expect([reach.lastFailed(), reach.justFailed()]).toEqual([false, true]);
    clock.now += 1_500;
    expect(reach.justFailed()).toBe(false);
  });

  it("tells of a return once, after the state says so, and never of an answer in a good connection", () => {
    const reach = createReach();
    const seen: boolean[] = [];
    const leave = reach.onReturn(() => seen.push(reach.lastFailed()));
    reach.report(true);
    reach.report(false);
    expect(seen).toEqual([]);
    reach.report(true);
    reach.report(true);
    expect(seen).toEqual([false]);
    leave();
    reach.report(false);
    reach.report(true);
    expect(seen).toEqual([false]);
  });
});

const client = (fetchImpl: typeof fetch, told: (kind: ApiResult["kind"]) => void) =>
  createClient({
    baseUrl: "https://api.test",
    deviceId: async () => "device",
    language: () => "en",
    fetchImpl,
    onAnswer: (answer) => told(answer.kind),
  });
const broken = async () => new Response(JSON.stringify({ code: "x" }), { status: 500 });

describe("the client tells what every call came to", () => {
  it("an error answer is an answer", async () => {
    const told = vi.fn();
    await client(broken, told).request({ method: "GET", path: "/v1/me" });
    expect(told.mock.calls).toEqual([["error"]]);
  });

  it("a call without an answer is told as lost, a path that is never sent is not told", async () => {
    const told = vi.fn();
    const lost = client(() => Promise.reject(new Error("no network")), told);
    await lost.request({ method: "GET", path: "/v1/me" });
    await lost.request({ method: "GET", path: "/v1/../x" });
    expect(told.mock.calls).toEqual([["network"]]);
  });
});
