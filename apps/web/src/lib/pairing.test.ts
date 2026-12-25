import { describe, expect, it } from "vitest";
import { PAIR_CODE_MS, pairingStep, type Ask, type Phase } from "#src/lib/pairing.ts";
import type { PostResult } from "#src/lib/post-json.ts";

const STARTING: Phase = { kind: "starting" };
const DOWN: PostResult = { ok: false, body: undefined, status: 0 };
const UNPAIRED: PostResult = { ok: false, body: { code: "device_unpaired" }, status: 401 };
const SLOWED: PostResult = { ok: false, body: { code: "too_many_attempts" }, status: 429 };
const PENDING: PostResult = {
  ok: true,
  body: { state: "pending", kind: "kiosk", expiresAt: "2020-01-01T00:00:00Z" },
};
const pairing = (code: string): PostResult => ({
  ok: true,
  body: { state: "pending", kind: "kiosk", code, expiresAt: "2020-01-01T00:00:00Z" },
});
const PAIRED: PostResult = {
  ok: true,
  body: { state: "paired", activated: true, kind: "kiosk", label: "Gate" },
};

/** A server whose answers are given by their path, and what it was asked. */
function server(answers: Readonly<Record<string, PostResult>>, now = 5000) {
  const asked: string[] = [];
  const answer = (method: string, path: string) => {
    asked.push(`${method} ${path}`);
    return Promise.resolve(answers[`${method} ${path}`] ?? DOWN);
  };
  const ask: Ask = {
    get: (path) => answer("GET", path),
    post: (path) => answer("POST", path),
    now: () => now,
  };
  return { ask, asked };
}

describe("a page that is not paired yet (T-309, ADR-239)", () => {
  it("asks for a code once, and shows it", async () => {
    const { ask, asked } = server({
      "GET /v1/device": UNPAIRED,
      "POST /v1/device/pairing": pairing("ABCD-EFGH"),
    });
    expect(await pairingStep(ask, "kiosk", STARTING)).toEqual({
      phase: { kind: "pending", code: "ABCD-EFGH", gotAt: 5000 },
      delayMs: 3000,
    });
    expect(asked).toEqual(["GET /v1/device", "POST /v1/device/pairing"]);
  });

  it("says it is busy when no code is to be had, and slows down when it is told to", async () => {
    const full = server({ "GET /v1/device": UNPAIRED, "POST /v1/device/pairing": SLOWED });
    expect(await pairingStep(full.ask, "kiosk", STARTING)).toEqual({
      phase: { kind: "busy" },
      delayMs: 5000,
    });
    const broken = server({ "GET /v1/device": UNPAIRED });
    expect(await pairingStep(broken.ask, "kiosk", STARTING)).toEqual({
      phase: { kind: "busy" },
      delayMs: 3000,
    });
  });

  it("asks for a new code after a reload, since the server keeps none", async () => {
    const { ask, asked } = server({
      "GET /v1/device": PENDING,
      "POST /v1/device/pairing/renew": pairing("JKMN-PQRS"),
    });
    expect((await pairingStep(ask, "kiosk", STARTING)).phase).toMatchObject({ code: "JKMN-PQRS" });
    expect(asked).toEqual(["GET /v1/device", "POST /v1/device/pairing/renew"]);
  });

  it("goes by how long a code has been up, whatever the clock of the device says", async () => {
    const shown: Phase = { kind: "pending", code: "ABCD-EFGH", gotAt: 1000 };
    const answers = {
      "GET /v1/device": PENDING,
      "POST /v1/device/pairing/renew": pairing("JKMN-PQRS"),
    };
    const young = server(answers, 1000 + PAIR_CODE_MS - 1);
    expect((await pairingStep(young.ask, "kiosk", shown)).phase).toBe(shown);
    expect(young.asked).toEqual(["GET /v1/device"]);
    // The end of its life, and a clock that was set back while it was up.
    for (const now of [1000 + PAIR_CODE_MS, 999]) {
      const old = server(answers, now);
      expect((await pairingStep(old.ask, "kiosk", shown)).phase).toEqual({
        kind: "pending",
        code: "JKMN-PQRS",
        gotAt: now,
      });
    }
  });

  it("keeps its code without a connection, but not one whose life is over", async () => {
    const shown: Phase = { kind: "pending", code: "ABCD-EFGH", gotAt: 1000 };
    expect(await pairingStep(server({}, 2000).ask, "kiosk", shown)).toEqual({
      phase: shown,
      delayMs: 3000,
    });
    const late = server({}, 1000 + PAIR_CODE_MS);
    expect((await pairingStep(late.ask, "kiosk", shown)).phase).toEqual(STARTING);
  });
});

describe("a page that is paired", () => {
  it("replaces its secret before it shows anything, then asks again at once", async () => {
    const waiting: PostResult = { ok: true, body: { state: "paired", activated: false } };
    const { ask, asked } = server({
      "GET /v1/device": waiting,
      "POST /v1/device/activate": { ok: true, body: undefined },
    });
    expect(await pairingStep(ask, "kiosk", STARTING)).toEqual({ phase: STARTING, delayMs: 300 });
    expect(asked).toEqual(["GET /v1/device", "POST /v1/device/activate"]);
    const refused = server({ "GET /v1/device": waiting, "POST /v1/device/activate": SLOWED });
    expect((await pairingStep(refused.ask, "kiosk", STARTING)).delayMs).toBe(5000);
  });

  it("shows its view, with when the server was last heard", async () => {
    const { ask } = server({ "GET /v1/device": PAIRED }, 7000);
    expect(await pairingStep(ask, "kiosk", STARTING)).toMatchObject({
      phase: { kind: "paired", heardAt: 7000, view: { kind: "kiosk", label: "Gate" } },
      delayMs: 3000,
    });
  });

  it("keeps what it shows while nothing answers, and remembers since when", async () => {
    const paired = (await pairingStep(server({ "GET /v1/device": PAIRED }).ask, "kiosk", STARTING))
      .phase;
    const broken = { ok: false, body: { code: "internal" }, status: 500 } as const;
    for (const answer of [DOWN, broken]) {
      const step = await pairingStep(
        server({ "GET /v1/device": answer }, 9000).ask,
        "kiosk",
        paired,
      );
      expect(step).toEqual({ phase: paired, delayMs: 3000 });
      expect(step.phase).toMatchObject({ heardAt: 5000 });
    }
    // Told to slow down is an answer: the connection is fine.
    const slowed = await pairingStep(
      server({ "GET /v1/device": SLOWED }, 9000).ask,
      "kiosk",
      paired,
    );
    expect(slowed).toMatchObject({ phase: { kind: "paired", heardAt: 9000 }, delayMs: 5000 });
  });

  it("starts over with a new code once it is no longer paired", async () => {
    const paired = (await pairingStep(server({ "GET /v1/device": PAIRED }).ask, "kiosk", STARTING))
      .phase;
    const { ask } = server({
      "GET /v1/device": UNPAIRED,
      "POST /v1/device/pairing": pairing("ABCD-EFGH"),
    });
    expect((await pairingStep(ask, "kiosk", paired)).phase).toMatchObject({ code: "ABCD-EFGH" });
  });

  it("never asks in a rush while nothing answers at the start", async () => {
    expect(await pairingStep(server({}).ask, "kiosk", STARTING)).toEqual({
      phase: STARTING,
      delayMs: 3000,
    });
  });
});
