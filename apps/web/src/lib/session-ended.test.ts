import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FROM_A_TIMER, requestJson } from "#src/lib/post-json.ts";
import { onEnded, saysEnded } from "#src/lib/session-ended.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("an ended session", () => {
  it.each(["unauthenticated", "session_expired"])("is what a 401 with %s says", (code) => {
    expect(saysEnded(401, { code })).toBe(true);
  });

  it.each([
    [401, { code: "invalid_credentials" }],
    [401, { code: "invalid_code" }],
    [401, { code: "device_unpaired" }],
    [401, undefined],
    [401, "unauthenticated"],
    [403, { code: "unauthenticated" }],
    [0, undefined],
  ])("is not what %i with %j says", (status, body) => {
    expect(saysEnded(status, body)).toBe(false);
  });
});

/** The API answers every call like this. */
const answerWith = (status: number, body: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );

describe("a page that hears of it", () => {
  beforeEach(() => {
    vi.stubGlobal("window", new EventTarget());
  });

  it("hears it from any call to the API, until it stops listening", async () => {
    const heard = vi.fn();
    const stop = onEnded(heard);
    answerWith(200, {});
    await requestJson("GET", "/v1/admin/overview");
    expect(heard).not.toHaveBeenCalled();
    answerWith(401, { code: "session_expired" });
    await requestJson("GET", "/v1/admin/overview");
    await requestJson("POST", "/v1/admin/flags/1", {});
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    await requestJson("GET", "/v1/admin/overview");
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("hears whether the person did something or the page asked by itself", async () => {
    const heard = vi.fn();
    const stop = onEnded(heard);
    answerWith(401, { code: "session_expired" });
    await requestJson("GET", "/v1/admin/overview");
    await requestJson("GET", "/v1/staff/me", undefined, FROM_A_TIMER);
    expect(heard.mock.calls).toEqual([[false], [true]]);
    stop();
  });
});
