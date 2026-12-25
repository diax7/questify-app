import { describe, expect, it, vi } from "vitest";
import type { ApiResult } from "#src/api/client.ts";
import { createOutdated, outdatedOf } from "#src/api/outdated.ts";

const refused = (details: Record<string, unknown>, status = 426): ApiResult => ({
  kind: "error",
  status,
  code: "update_required",
  message: null,
  details,
  headers: new Headers(),
});
const ok: ApiResult = { kind: "ok", status: 200, body: {}, headers: new Headers() };
const error = (status: number): ApiResult => ({
  kind: "error",
  status,
  code: "x",
  message: null,
  details: {},
  headers: new Headers(),
});

const IOS = "https://apps.apple.com/app/id123";
const ANDROID = "https://play.google.com/store/apps/details?id=app.test";

describe("outdatedOf", () => {
  it("reads the lowest version and both store links", () => {
    expect(
      outdatedOf(refused({ minimumVersion: "2.0.0", stores: { ios: IOS, android: ANDROID } })),
    ).toEqual({ minimumVersion: "2.0.0", stores: { ios: IOS, android: ANDROID } });
  });

  it("is not the app's business when a mini-game is too new, which names no version", () => {
    expect(outdatedOf(refused({}))).toBeNull();
    expect(outdatedOf(refused({ minimumVersion: 2 }))).toBeNull();
    expect(outdatedOf(refused({ minimumVersion: "2.0.0" }, 422))).toBeNull();
    expect(outdatedOf(ok)).toBeNull();
    expect(outdatedOf({ kind: "network" })).toBeNull();
  });

  it("never keeps a link to anything but the two stores", () => {
    const links = [
      ["https://apps.apple.com.evil.test/app", "https://play.google.com@evil.test/x"],
      ["http://apps.apple.com/app/id1", "market://details?id=app.test"],
      [ANDROID, IOS],
      ["https://apps.apple.com/a b", 7],
      [null, undefined],
    ];
    for (const [ios, android] of links) {
      const { stores } = outdatedOf(
        refused({ minimumVersion: "2.0.0", stores: { ios, android } }),
      ) ?? { stores: undefined };
      expect(stores, String(ios)).toEqual({ ios: null, android: null });
    }
    expect(outdatedOf(refused({ minimumVersion: "2.0.0", stores: "x" }))?.stores).toEqual({
      ios: null,
      android: null,
    });
  });
});

describe("createOutdated", () => {
  const version = refused({ minimumVersion: "2.0.0" });

  it("holds the refusal until an answer that only an accepted build gets", () => {
    const store = createOutdated();
    expect(store.current()).toBeNull();
    store.report(version);
    expect(store.current()?.minimumVersion).toBe("2.0.0");
    for (const nothing of [{ kind: "network" } as const, error(502), error(401), refused({})]) {
      store.report(nothing);
      expect(store.current()?.minimumVersion).toBe("2.0.0");
    }
    store.report(ok);
    expect(store.current()).toBeNull();
  });

  it("takes 'not changed' as an accepted answer, the one the regular reads get", () => {
    const store = createOutdated();
    store.report(version);
    store.report(error(304));
    expect(store.current()).toBeNull();
  });

  it("tells its listeners once for each change, not for every refused call", () => {
    const store = createOutdated();
    const told = vi.fn();
    const leave = store.subscribe(told);
    store.report(ok);
    expect(told).not.toHaveBeenCalled();
    store.report(version);
    const first = store.current();
    store.report(version);
    expect(store.current()).toBe(first);
    expect(told).toHaveBeenCalledTimes(1);
    store.report(refused({ minimumVersion: "3.0.0" }));
    expect(told).toHaveBeenCalledTimes(2);
    leave();
    store.report(ok);
    expect(told).toHaveBeenCalledTimes(2);
  });
});
