import { describe, expect, it } from "vitest";
import { joinBurst, mistypes, VENUE_ADDRESS, visit } from "./join.mjs";
import { newCalls } from "./stats.mjs";

type Call = Readonly<{
  method: string;
  path: string;
  headers: Record<string, string>;
  body?: unknown;
}>;

const CARD = { version: "4", nameNotice: { audience: "everyone", text: {} } };

/** An API that knows the code LOAD1 only, and lets everyone in; it keeps what it was asked. */
function fakeApi(card: object = CARD) {
  const calls: Call[] = [];
  return {
    calls,
    async send(method: string, path: string, headers: Record<string, string>, body?: unknown) {
      calls.push({ method, path, headers, body });
      const known = method === "POST" || path.endsWith("/LOAD1");
      return { status: known ? "200" : "404", body: known ? JSON.stringify({ card }) : "{}" };
    },
  };
}

const newRecord = () => ({ card: newCalls(), join: newCalls(), wrong: newCalls() });
const hall = { code: "LOAD1", tokens: ["ann", "bob"], typos: 0 };

describe("mistypes", () => {
  it("spreads the share evenly over the guests, the same ones on every run", () => {
    const wrong = Array.from({ length: 1000 }, (_x, i) => i).filter((i) => mistypes(i, 0.05));
    expect(wrong).toHaveLength(50);
    expect(wrong.slice(0, 3)).toEqual([19, 39, 59]);
  });

  it("is nobody at 0 and everybody at 1", () => {
    expect([0, 1, 2].some((i) => mistypes(i, 0))).toBe(false);
    expect([0, 1, 2].every((i) => mistypes(i, 1))).toBe(true);
  });
});

describe("visit", () => {
  it("opens the card, then joins with the guest's session and the card they saw", async () => {
    const api = fakeApi();
    const record = newRecord();
    await visit(api, hall, record, 1, performance.now());
    const from = { "x-forwarded-for": VENUE_ADDRESS };
    expect(api.calls).toEqual([
      { method: "GET", path: "/v1/public/events/LOAD1", headers: from, body: undefined },
      {
        method: "POST",
        path: "/v1/join",
        headers: { ...from, authorization: "Bearer bob" },
        body: { joinCode: "LOAD1", via: "qr", cardVersion: "4", nameNotice: "everyone" },
      },
    ]);
    expect(record.card.statuses).toEqual({ "200": 1 });
    expect(record.join.statuses).toEqual({ "200": 1 });
    expect(record.wrong.statuses).toEqual({});
  });

  it("sends no audience back when the card has no sentence about names", async () => {
    const api = fakeApi({ version: "4", nameNotice: null });
    await visit(api, hall, newRecord(), 0, performance.now());
    expect(api.calls[1]?.body).toMatchObject({ nameNotice: null });
  });

  it("types a wrong code first when the guest mistypes, from the same address", async () => {
    const api = fakeApi();
    const record = newRecord();
    await visit(api, { ...hall, typos: 1 }, record, 0, performance.now());
    expect(api.calls.map((call) => call.path)).toEqual([
      "/v1/public/events/ZZ0000",
      "/v1/public/events/LOAD1",
      "/v1/join",
    ]);
    expect(new Set(api.calls.map((call) => call.headers["x-forwarded-for"]))).toEqual(
      new Set([VENUE_ADDRESS]),
    );
    expect(record.wrong.statuses).toEqual({ "404": 1 });
    expect(record.card.statuses).toEqual({ "200": 1 });
  });

  it("only opens the card for a guest without a session", async () => {
    const api = fakeApi();
    await visit(api, hall, newRecord(), 2, performance.now());
    expect(api.calls).toHaveLength(1);
  });

  it("does not try to join when the card was refused", async () => {
    const api = fakeApi();
    const record = newRecord();
    await visit(api, { ...hall, code: "GONE12" }, record, 0, performance.now());
    expect(api.calls).toHaveLength(1);
    expect(record.card.statuses).toEqual({ "404": 1 });
  });
});

describe("joinBurst", () => {
  it("runs its steps one after another, each guest once, over every API", async () => {
    const [one, two] = [fakeApi(), fakeApi()];
    const result: { join: { guests: number; unsent: number }[] } = { join: [] };
    const tokens = ["a", "b", "c", "d", "e"];
    const steps = [
      { ratePerSecond: 1000, seconds: 0.003 },
      { ratePerSecond: 500, seconds: 0.004 },
    ];
    const job = { maxInFlight: 100, join: { ...hall, tokens, steps } };
    await joinBurst(job, [one, two], result);
    expect(result.join.map(({ guests, unsent }) => ({ guests, unsent }))).toEqual([
      { guests: 3, unsent: 0 },
      { guests: 2, unsent: 0 },
    ]);
    const joinedAt = (api: typeof one) =>
      api.calls.filter((c) => c.method === "POST").map((c) => c.headers["authorization"]);
    expect(joinedAt(one).toSorted()).toEqual(["Bearer a", "Bearer c", "Bearer e"]);
    expect(joinedAt(two).toSorted()).toEqual(["Bearer b", "Bearer d"]);
  });

  it("counts the guests it could not send", async () => {
    const api = {
      send: () => new Promise((resolve) => setTimeout(resolve, 50, { status: "404", body: "{}" })),
    };
    const result: { join: { guests: number; unsent: number }[] } = { join: [] };
    const steps = [{ ratePerSecond: 1000, seconds: 0.01 }];
    await joinBurst({ maxInFlight: 4, join: { ...hall, steps } }, [api], result);
    expect(result.join[0]).toMatchObject({ guests: 10, unsent: 6 });
  });
});
