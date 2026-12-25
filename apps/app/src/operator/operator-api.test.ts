import { describe, expect, it, vi } from "vitest";
import {
  fetchOperatorEvents,
  fetchSaleRewards,
  fetchStations,
  fetchStationToday,
  offerSaleAtDesk,
  operatorEventOf,
  pollSale,
  practiceScanPlayer,
  scanFor,
  scanPlayer,
  withdrawSaleAtDesk,
} from "#src/operator/operator-api.ts";
import { SCAN_LIMIT_MS } from "#src/operator/station-flow.ts";

const ok = (body: unknown) => ({ kind: "ok" as const, status: 200, body, headers: new Headers() });
const error = (status: number, code: string) => ({
  kind: "error" as const,
  status,
  code,
  message: { ar: "م", en: "m" },
  details: {},
  headers: new Headers(),
});
const recording = (answer: unknown) => {
  const sent: Record<string, unknown>[] = [];
  return {
    sent,
    session: {
      request: async (request: Record<string, unknown>) => {
        sent.push(request);
        return answer as ReturnType<typeof ok>;
      },
    },
  };
};

const SCAN = { questId: "q1", code: "c".repeat(50), idempotencyKey: "k1" };
const GREEN = { result: "completed", points: 25, occurrence: 1, player: null };

describe("scanFor (ADR-249: the one place the station picks its door)", () => {
  it("posts only to the practice route with no key when practice is on", async () => {
    const { sent, session } = recording(ok({ ...GREEN, practice: true }));
    expect(scanFor(true)).toBe(practiceScanPlayer);
    const answer = await scanFor(true)(session, SCAN);
    expect(sent).toEqual([
      {
        method: "POST",
        path: "/v1/operator/scan/practice",
        body: { questId: "q1", code: SCAN.code },
        timeoutMs: SCAN_LIMIT_MS,
      },
    ]);
    expect(answer).toEqual({
      kind: "result",
      result: { color: "green", points: 25, player: null, bonusPoints: null },
      practice: true,
    });
  });

  it("posts only to the real route with its key when practice is off", async () => {
    const { sent, session } = recording(ok(GREEN));
    expect(scanFor(false)).toBe(scanPlayer);
    const answer = await scanFor(false)(session, SCAN);
    expect(sent).toEqual([
      {
        method: "POST",
        path: "/v1/operator/scan",
        body: { questId: "q1", code: SCAN.code },
        timeoutMs: SCAN_LIMIT_MS,
        headers: { "idempotency-key": "k1" },
      },
    ]);
    expect(answer).toMatchObject({ kind: "result", practice: false });
  });

  it("takes the practice line from the server's answer, never from the switch (CTO MAJOR-1)", async () => {
    expect(await practiceScanPlayer(recording(ok(GREEN)).session, SCAN)).toMatchObject({
      practice: false,
    });
    expect(
      await scanPlayer(recording(ok({ ...GREEN, practice: true })).session, SCAN),
    ).toMatchObject({ practice: true });
  });

  it("answers removed for not_operator and reads a practice red", async () => {
    expect(await practiceScanPlayer(recording(error(403, "not_operator")).session, SCAN)).toEqual({
      kind: "removed",
    });
    const red = await practiceScanPlayer(
      recording(ok({ result: "refused", reason: "going_live", player: null, practice: true }))
        .session,
      SCAN,
    );
    expect(red).toEqual({
      kind: "result",
      result: { color: "red", reason: "operator.red.goingLive", player: null },
      practice: true,
    });
  });
});

describe("a scan the server could not decide", () => {
  it.each([
    [500, "internal"],
    [503, "unavailable"],
    [409, "request_in_progress"],
  ])("%i %s: it may yet count, so it is no refusal", async (status, code) => {
    expect(await scanPlayer(recording(error(status, code)).session, SCAN)).toEqual({
      kind: "network",
    });
  });

  it("is told from a no", async () => {
    expect(await scanPlayer(recording(error(422, "invalid_body")).session, SCAN)).toEqual({
      kind: "refused",
      code: "invalid_body",
      message: { ar: "م", en: "m" },
    });
  });

  it.each([
    [426, "update_required"],
    [429, "too_many_requests"],
    [403, "legal_acceptance_required"],
    [404, "event_unavailable"],
    [403, "unknown_error"],
  ])("%i %s: a no that says nothing of the scan sent before it", async (status, code) => {
    expect(await scanPlayer(recording(error(status, code)).session, SCAN)).toEqual({
      kind: "refused",
      code,
      message: { ar: "م", en: "m" },
      open: true,
    });
  });
});

describe("fetchStationToday (FR-928)", () => {
  it("reads the two counts from the station's path", async () => {
    const { sent, session } = recording(ok({ today: 40, lastHour: 6 }));
    expect(await fetchStationToday(session, "e 1", "q1")).toEqual({
      kind: "counts",
      counts: { today: 40, lastHour: 6 },
    });
    expect(sent).toEqual([{ method: "GET", path: "/v1/operator/events/e%201/stations/q1/today" }]);
  });

  it("answers removed, a refusal, or network for a body it cannot read", async () => {
    expect(
      await fetchStationToday(recording(error(403, "not_operator")).session, "e", "q"),
    ).toEqual({ kind: "removed" });
    expect(
      await fetchStationToday(recording(error(403, "outside_quests")).session, "e", "q"),
    ).toMatchObject({ kind: "refused", code: "outside_quests" });
    expect(await fetchStationToday(recording(ok({ today: "4" })).session, "e", "q")).toEqual({
      kind: "network",
    });
    expect(await fetchStationToday(recording({ kind: "network" }).session, "e", "q")).toEqual({
      kind: "network",
    });
  });
});

const stationsAt = async (serverNow: unknown) =>
  fetchStations(recording(ok({ stations: [], serverNow })).session, "e1");

describe("the stations (FR-921)", () => {
  const row = {
    questId: "q1",
    title: { ar: "القهوة", en: "Coffee" },
    points: 50,
    doneToday: 3,
    doneTotal: 9,
  };
  const read = (more: object) =>
    fetchStations(recording(ok({ stations: [{ ...row, ...more }] })).session, "e1");

  it("come with what they are and between which moments a scan counts", async () => {
    const hours = { opensAt: "2026-12-24T15:00:00.000Z", closesAt: "2026-12-24T20:30:00.000Z" };
    expect(await read({ type: "challenge", ...hours })).toEqual({
      kind: "stations",
      stations: [{ ...row, challenge: true, ...hours }],
      aheadMs: 0,
    });
  });

  it("have no hours when none are set, none are told, or this app cannot read them", async () => {
    const always = { stations: [{ ...row, challenge: false, opensAt: null, closesAt: null }] };
    for (const told of [{ opensAt: null, closesAt: null }, {}, { opensAt: 18, closesAt: "late" }])
      expect(await read({ type: "scan_qr", ...told })).toMatchObject(always);
  });

  it("leave out a quest that is hidden or deleted: no scan would count there", async () => {
    expect(await read({ visible: false })).toMatchObject({ kind: "stations", stations: [] });
    expect(await read({ visible: true })).toMatchObject({ stations: [{ questId: "q1" }] });
  });

  it("bring the server's clock along: a phone that is set wrong tells the hours by it", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T14:00:00.000Z") });
    expect(await stationsAt("2026-12-24T14:20:00.000Z")).toMatchObject({ aheadMs: 20 * 60_000 });
    expect(await stationsAt("2026-12-24T13:59:00.000Z")).toMatchObject({ aheadMs: -60_000 });
    expect(await stationsAt("soon")).toMatchObject({ aheadMs: 0 });
    vi.useRealTimers();
  });
});

describe("the desk sale's calls (T-612)", () => {
  const LIST = { result: "found", rewards: [{ id: "r1", kind: "item", price: 300, can: "ok" }] };

  it("lists what the scanned player can buy from the same My QR the lookup read", async () => {
    const { sent, session } = recording(ok(LIST));
    expect(await fetchSaleRewards(session, "e1", "code")).toEqual({
      kind: "list",
      list: {
        kind: "rewards",
        rewards: [{ id: "r1", kind: "item", name: { ar: null, en: null }, price: 300, can: "ok" }],
      },
    });
    expect(sent).toEqual([
      {
        method: "POST",
        path: "/v1/operator/desk/sale-rewards",
        body: { eventId: "e1", code: "code" },
      },
    ]);
    expect(await fetchSaleRewards(recording(ok({ result: "?" })).session, "e", "c")).toEqual({
      kind: "network",
    });
    expect(await fetchSaleRewards(recording(error(403, "not_operator")).session, "e", "c")).toEqual(
      { kind: "removed" },
    );
  });

  it("offers with the tap's key, and reads a refused scan as a list result", async () => {
    const offered = recording(ok({ result: "offered", sale: { id: "s1", justBought: true } }));
    const request = { eventId: "e1", code: "code", rewardId: "r1" };
    expect(await offerSaleAtDesk(offered.session, request, "k1")).toEqual({
      kind: "offered",
      saleId: "s1",
      justBought: true,
    });
    expect(offered.sent).toEqual([
      {
        method: "POST",
        path: "/v1/operator/desk/sales",
        body: request,
        headers: { "idempotency-key": "k1" },
      },
    ]);
    const old = recording(ok({ result: "refused", reason: "old_code" }));
    expect(await offerSaleAtDesk(old.session, request, "k")).toEqual({
      kind: "list",
      list: { kind: "refused", reason: "operator.red.oldCode" },
    });
    expect(await offerSaleAtDesk(recording(ok("x")).session, request, "k")).toEqual({
      kind: "network",
    });
    expect(
      await offerSaleAtDesk(recording(error(409, "desk_busy")).session, request, "k"),
    ).toMatchObject({ kind: "refused", code: "desk_busy" });
  });

  it("polls the sale's state and withdraws it by its id", async () => {
    const polled = recording(ok({ status: "refused", reason: "sold_out" }));
    expect(await pollSale(polled.session, "s 1")).toEqual({
      kind: "poll",
      status: "refused",
      reason: "sold_out",
    });
    expect(polled.sent).toEqual([{ method: "GET", path: "/v1/operator/desk/sales/s%201" }]);
    expect(await pollSale(recording(ok({ status: "offered" })).session, "s")).toEqual({
      kind: "poll",
      status: "offered",
      reason: null,
    });
    const withdrawn = recording(ok({ withdrawn: true }));
    expect(await withdrawSaleAtDesk(withdrawn.session, "s1")).toEqual({ kind: "withdrawn" });
    expect(withdrawn.sent).toEqual([
      { method: "POST", path: "/v1/operator/desk/sales/s1/withdraw" },
    ]);
  });

  it("says of an offer that was over before the desk took it back that it had ended", async () => {
    const answers = [ok({ withdrawn: false }), ok({}), { kind: "network" }];
    const kinds = answers.map(
      async (answer) => (await withdrawSaleAtDesk(recording(answer).session, "s1")).kind,
    );
    expect(await Promise.all(kinds)).toEqual(["ended", "network", "network"]);
  });
});

describe("a list that was cut off on its way", () => {
  it("is no answer, so nobody reads that there is nothing", async () => {
    for (const body of [{}, null, "<html>", { events: 3, stations: {} }]) {
      expect(await fetchOperatorEvents(recording(ok(body)).session)).toEqual({ kind: "network" });
      expect(await fetchStations(recording(ok(body)).session, "e1")).toEqual({ kind: "network" });
    }
    const empty = recording(ok({ events: [], stations: [] })).session;
    expect(await fetchOperatorEvents(empty)).toEqual({ kind: "events", events: [] });
    expect(await fetchStations(empty, "e1")).toEqual({
      kind: "stations",
      stations: [],
      aheadMs: 0,
    });
  });
});

describe("operatorEventOf", () => {
  const row = {
    eventId: "e1",
    name: { ar: "ليالي الفوانيس", en: null },
    statusNow: "live",
    timezone: "Asia/Dubai",
    abilities: ["review", 3],
    canPlay: true,
    questIds: ["q1"],
    enrollmentStatus: "active",
    more: "from a newer server",
  };

  it("reads an event this person works at, from the server or from the phone", () => {
    const { more: _more, ...known } = row;
    expect(operatorEventOf(row)).toEqual({ ...known, abilities: ["review"] });
    expect(operatorEventOf(JSON.parse(JSON.stringify(operatorEventOf(row))))).toEqual(
      operatorEventOf(row),
    );
  });

  it("reads nothing without an id or a name, and fills in the rest", () => {
    expect(operatorEventOf(null)).toBeUndefined();
    expect(operatorEventOf({ ...row, name: "Lantern Nights" })).toBeUndefined();
    expect(operatorEventOf({ eventId: "e1", name: row.name })).toMatchObject({
      timezone: "Asia/Riyadh",
      abilities: [],
      canPlay: false,
      questIds: [],
      enrollmentStatus: null,
    });
  });
});
