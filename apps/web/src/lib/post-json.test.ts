import { afterEach, describe, expect, it, vi } from "vitest";
import {
  afterChanges,
  isTransientFailure,
  onChanged,
  requestJson,
  type Changed,
} from "#src/lib/post-json.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("isTransientFailure", () => {
  it.each([
    ["a dropped connection", { ok: false, body: undefined, status: 0 }],
    ["a server fault", { ok: false, body: undefined, status: 500 }],
    ["a bad gateway", { ok: false, body: undefined, status: 502 }],
    ["a failure with no status", { ok: false, body: undefined }],
  ] as const)("keeps the key after %s", (_name, result) => {
    expect(isTransientFailure(result)).toBe(true);
  });

  it.each([
    ["a validation refusal", { ok: false, body: {}, status: 422 }],
    ["a conflict", { ok: false, body: {}, status: 409 }],
    ["a missing page", { ok: false, body: {}, status: 404 }],
    ["a rate limit", { ok: false, body: {}, status: 429 }],
  ] as const)("ends the key after %s", (_name, result) => {
    expect(isTransientFailure(result)).toBe(false);
  });

  it("is false for a success", () => {
    expect(isTransientFailure({ ok: true, body: {}, status: 200 })).toBe(false);
  });
});

describe("requestJson", () => {
  it("answers the HTTP status with the body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ code: "daily_content_conflict" }), { status: 409 }),
      ),
    );
    expect(await requestJson("PUT", "/v1/x", { a: 1 })).toEqual({
      ok: false,
      body: { code: "daily_content_conflict" },
      status: 409,
    });
  });

  it("answers status 0 and no body when the connection drops", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("network down");
      }),
    );
    const result = await requestJson("GET", "/v1/x");
    expect(result).toEqual({ ok: false, body: undefined, status: 0 });
    expect(isTransientFailure(result)).toBe(true);
  });

  it("tells the page which change the API took, and is silent about reads and refusals", async () => {
    const heard: Changed[] = [];
    vi.stubGlobal("window", new EventTarget());
    const stop = onChanged((change) => heard.push(change));
    let status = 200;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status })),
    );
    await requestJson("GET", "/v1/read");
    await requestJson("POST", "/v1/reply", {});
    status = 409;
    await requestJson("PATCH", "/v1/refused", {});
    status = 200;
    stop();
    await requestJson("POST", "/v1/after", {});
    expect(heard).toEqual([{ method: "POST", path: "/v1/reply" }]);
  });
});

describe("afterChanges", () => {
  it("says at once that something was changed, before it reads", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}")),
    );
    const read = vi.fn();
    const atOnce = vi.fn();
    const stop = afterChanges("/v1/admin/", read, atOnce);
    await requestJson("POST", "/v1/organizers/1/events", {});
    expect(atOnce).not.toHaveBeenCalled();
    await requestJson("PUT", "/v1/admin/flags/1", {});
    expect(atOnce).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalled();
    stop();
  });

  it("reads once after the last of several changes under its address, and not after others", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}")),
    );
    const read = vi.fn();
    const stop = afterChanges("/v1/admin/", read);
    await requestJson("POST", "/v1/organizers/1/events", {});
    vi.advanceTimersByTime(1000);
    expect(read).not.toHaveBeenCalled();
    await requestJson("POST", "/v1/admin/flags/1", {});
    vi.advanceTimersByTime(300);
    await requestJson("POST", "/v1/admin/flags/2", {});
    vi.advanceTimersByTime(300);
    expect(read).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(read).toHaveBeenCalledTimes(1);
    await requestJson("POST", "/v1/admin/flags/3", {});
    stop();
    vi.advanceTimersByTime(1000);
    expect(read).toHaveBeenCalledTimes(1);
  });
});
