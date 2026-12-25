import { DEFAULT_TERMS, readEventTerms } from "@questify/shared";
import type { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";
import { createAuthKeys } from "#src/auth/keys";
import type { Caller } from "#src/auth/sign-in";
import {
  acceptHandover,
  cancelAtDesk,
  declineHandover,
  deskViewOf,
  findAtDesk,
  foundOf,
  handOver,
  lookUp,
  myDeskItems,
  offerState,
  operatorDesk,
  startCollect,
  waitingAtDesk,
} from "#src/desk/desk";
import { createMyCodeKey, myCode } from "#src/quests/qr";
import type { ObjectStore } from "#src/storage/client";

const GEMS = { ar: { one: "جوهرة", many: "جواهر" }, en: { one: "gem", many: "gems" } };

const PLAYER = "11111111-1111-4111-8111-111111111111";
const OPERATOR = "22222222-2222-4222-8222-222222222222";
const EVENT = "33333333-3333-4333-8333-333333333333";
const AT = new Date("2030-01-01T10:00:00Z");
const LATER = new Date("2030-01-01T10:05:00Z");
const KEY = createMyCodeKey("q".repeat(40));
const KEYS = createAuthKeys("k".repeat(40));

type Answer = (sql: string, values: unknown[]) => Record<string, unknown>[] | Error;

/** A pool whose connection answers each call through `answer`; the transaction statements answer nothing. */
function fakePool(answer: Answer) {
  const statements: { sql: string; values: unknown[] }[] = [];
  const client = {
    query: vi.fn(async (sql: string, values: unknown[] = []) => {
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql) || sql.includes("set_config")) {
        return { rows: [] };
      }
      statements.push({ sql, values });
      const rows = answer(sql, values);
      if (rows instanceof Error) {
        throw rows;
      }
      return { rows };
    }),
    release: vi.fn(),
  };
  return {
    deps: { pool: { connect: async () => client } as unknown as Pool, myKey: KEY, keys: KEYS },
    statements,
  };
}

const pgError = (code: string | undefined, detail?: string) =>
  Object.assign(new Error("refused"), { code, ...(detail === undefined ? {} : { detail }) });

function caller() {
  const logged: unknown[][] = [];
  const value: Caller = {
    address: "127.0.0.1",
    userAgent: null,
    log: (event, fields) => logged.push([event, fields]),
  };
  return { value, logged };
}

const REQUEST = { operatorId: OPERATOR, redemptionId: "d1" };

describe("refusals (migration 0029's SQLSTATEs)", () => {
  it.each([
    ["RN404", undefined, { kind: "not_found" }],
    ["OP403", undefined, { kind: "not_operator" }],
    ["OA403", undefined, { kind: "ability_off" }],
    ["RE409", "handed_over", { kind: "reservation_ended", status: "handed_over" }],
    ["RE409", undefined, { kind: "reservation_ended", status: "" }],
    ["RA403", "banned", { kind: "enrollment_inactive", reason: "banned" }],
    ["OY409", undefined, { kind: "self_handover" }],
    ["RM409", undefined, { kind: "handover_mode" }],
    ["RS403", "desk_closed", { kind: "desk_closed" }],
    ["RO410", undefined, { kind: "offer_gone" }],
    ["RC409", undefined, { kind: "not_ready" }],
    ["OM422", undefined, { kind: "old_code" }],
    ["QC404", undefined, { kind: "not_in_event" }],
    ["RH409", "held", { kind: "held", hold: "held" }],
    ["RH409", "paused", { kind: "held", hold: "paused" }],
    ["RH409", undefined, { kind: "held", hold: "held" }],
    ["RP403", undefined, { kind: "redeem_paused" }],
  ] as const)("answers %s (%s) as its refusal", async (code, detail, expected) => {
    const { deps } = fakePool(() => pgError(code, detail));
    expect(await offerState(deps, REQUEST)).toEqual(expected);
  });

  it("throws anything else, with or without a code", async () => {
    const unknown = pgError("XX000");
    await expect(offerState(fakePool(() => unknown).deps, REQUEST)).rejects.toBe(unknown);
    const plain = new Error("down");
    await expect(offerState(fakePool(() => plain).deps, REQUEST)).rejects.toBe(plain);
  });
});

describe("deskViewOf", () => {
  it("reads every part of the desk", () => {
    expect(
      deskViewOf({
        desk_location_ar: "القاعة ب",
        desk_location_en: 7,
        desk_lat: "24.5",
        desk_lng: "46.25",
        desk_opens: [AT],
        desk_closes: [LATER],
        desk_state: "closed",
        handover_confirm: "desk_offer",
        timezone: "Asia/Dubai",
      }),
    ).toEqual({
      location: { ar: "القاعة ب", en: null },
      pin: { lat: 24.5, lng: 46.25 },
      hours: [{ opensAt: AT.toISOString(), closesAt: LATER.toISOString() }],
      state: "closed",
      confirm: "desk_offer",
      timeZone: "Asia/Dubai",
    });
  });

  it("answers no place, no pin and no hours when none is set", () => {
    expect(deskViewOf({ desk_location_ar: null, desk_location_en: null })).toMatchObject({
      location: null,
      pin: null,
      hours: null,
    });
    expect(deskViewOf({ desk_location_en: "Hall B" }).location).toEqual({ ar: null, en: "Hall B" });
  });

  it("is what the desk's header answers", async () => {
    const { deps, statements } = fakePool(() => [{ desk_state: "open", timezone: "UTC" }]);
    expect(await operatorDesk(deps, OPERATOR, EVENT)).toMatchObject({
      kind: "done",
      value: { state: "open", timeZone: "UTC" },
    });
    expect(statements).toEqual([{ sql: "SELECT * FROM operator_desk($1)", values: [EVENT] }]);
  });
});

describe("lookUp (FR-925)", () => {
  const code = myCode(KEY, PLAYER, 3);

  it("refuses a code that is not a My QR before the database, and logs why", async () => {
    const { deps, statements } = fakePool(() => []);
    const { value, logged } = caller();
    expect(
      await lookUp(deps, { operatorId: OPERATOR, eventId: EVENT, code: "nonsense" }, value),
    ).toEqual({
      kind: "done",
      value: { kind: "invalid_code" },
    });
    expect(statements).toEqual([]);
    expect(logged).toEqual([
      ["desk.lookup_refused", { reason: "invalid_code", problem: "not_questify" }],
    ]);
  });

  it("sends the code's player and version, and reads the player and their items", async () => {
    const { deps, statements } = fakePool(() => [
      {
        username: "sara_88",
        avatar: "fox",
        active: true,
        hold: "held",
        redemption_id: "d1",
        kind: "experience",
        name_ar: "صالة",
        name_en: null,
        reserved_at: AT,
        reserved_until: LATER,
        ready: true,
        offered: "yes",
        offer_until: null,
        rank: 2,
        source: "rank",
      },
      {
        username: "sara_88",
        avatar: "fox",
        active: true,
        hold: "held",
        redemption_id: "d2",
        kind: "item",
        name_ar: null,
        name_en: "Hoodie",
        reserved_at: null,
        reserved_until: "soon",
        ready: false,
        offered: true,
        offer_until: LATER,
        source: "quest",
      },
    ]);
    const result = await lookUp(
      deps,
      { operatorId: OPERATOR, eventId: EVENT, code },
      caller().value,
    );
    expect(statements).toEqual([
      { sql: "SELECT * FROM desk_lookup($1, $2, $3)", values: [EVENT, PLAYER, 3] },
      { sql: "SELECT desk_full_name($1, $2) AS name", values: [EVENT, "sara_88"] },
    ]);
    expect(result).toEqual({
      kind: "done",
      value: {
        kind: "found",
        player: { username: "sara_88", avatar: "fox", fullName: null },
        active: true,
        hold: "held",
        items: [
          {
            id: "d1",
            kind: "experience",
            name: { ar: "صالة", en: null },
            reservedAt: AT.toISOString(),
            reservedUntil: LATER.toISOString(),
            ready: true,
            offered: false,
            offerUntil: null,
            rank: 2,
            source: "rank",
            photoUrl: null,
            photoExpiresAt: null,
          },
          {
            id: "d2",
            kind: "item",
            name: { ar: null, en: "Hoodie" },
            reservedAt: null,
            reservedUntil: null,
            ready: false,
            offered: true,
            offerUntil: LATER.toISOString(),
            rank: null,
            source: "quest",
            photoUrl: null,
            photoExpiresAt: null,
          },
        ],
      },
    });
  });

  it("answers no items when the one row has none", async () => {
    const { deps } = fakePool(() => [
      { username: "a", avatar: "b", active: false, hold: null, redemption_id: null },
    ]);
    expect(
      await lookUp(deps, { operatorId: OPERATOR, eventId: EVENT, code }, caller().value),
    ).toEqual({
      kind: "done",
      value: {
        kind: "found",
        player: { username: "a", avatar: "b", fullName: null },
        active: false,
        hold: null,
        items: [],
      },
    });
  });

  it("gives the desk the full name its database answers, and none when it answers none", async () => {
    const named = fakePool((sql) =>
      sql.includes("desk_full_name")
        ? [{ name: "Sara Ahmed" }]
        : [{ username: "a", avatar: "b", active: true, hold: null, redemption_id: null }],
    );
    expect(
      await lookUp(named.deps, { operatorId: OPERATOR, eventId: EVENT, code }, caller().value),
    ).toMatchObject({ value: { player: { username: "a", fullName: "Sara Ahmed" } } });
  });
});

describe("foundOf", () => {
  it("reads only a known hold, and an active flag only when it is true", () => {
    expect(
      foundOf([{ username: "a", avatar: "b", active: "yes", hold: "paused", redemption_id: null }]),
    ).toMatchObject({
      active: false,
      hold: "paused",
    });
    expect(
      foundOf([{ username: "a", avatar: "b", active: true, hold: "banned", redemption_id: null }]),
    ).toMatchObject({
      active: true,
      hold: null,
    });
  });
});

/** A store whose links name what they were asked for. */
const linking = {
  signGet: (key: string, seconds: number) => ({
    url: `https://media.questify.test/${key}?for=${seconds}`,
    expiresAt: LATER,
  }),
} as unknown as ObjectStore;

const PICTURE = "o/o1/e/e1/picture/p1.jpg";
const PHOTO = {
  photoUrl: "https://media.questify.test/o/o1/e/e1/picturesmall/p1.jpg?for=300",
  photoExpiresAt: LATER,
};

describe("the prize's photo at the desk", () => {
  it("is a five-minute link to its small copy, and none for a prize without a photo", async () => {
    const row = { username: "a", avatar: "b", active: true, hold: null, kind: "item" };
    const { deps } = fakePool((sql) =>
      sql.includes("desk_full_name")
        ? []
        : [
            { ...row, redemption_id: "d1", picture: PICTURE },
            { ...row, redemption_id: "d2", picture: null },
          ],
    );
    const found = await lookUp(
      { ...deps, storage: linking },
      { operatorId: OPERATOR, eventId: EVENT, code: myCode(KEY, PLAYER, 3) },
      caller().value,
    );
    expect(found).toMatchObject({
      value: {
        items: [
          { id: "d1", ...PHOTO },
          { id: "d2", photoUrl: null, photoExpiresAt: null },
        ],
      },
    });
  });
});

describe("waitingAtDesk (the desk's list)", () => {
  const ASK = { operatorId: OPERATOR, eventId: EVENT, afterId: "d0", limit: 2 };

  it("asks for one page and answers each prize as a scan shows it, with whose it is", async () => {
    const { deps, statements } = fakePool(() => [
      {
        username: "sara_88",
        avatar: "fox",
        active: true,
        hold: "paused",
        redemption_id: "d1",
        kind: "item",
        name_ar: null,
        name_en: "Hoodie",
        reserved_at: AT,
        reserved_until: LATER,
        ready: false,
        offered: false,
        offer_until: null,
        rank: null,
        source: "shop",
        picture: PICTURE,
        full_name: "Sara Ahmed",
      },
      { username: "omar", avatar: "owl", active: false, hold: null, redemption_id: "d2" },
    ]);
    const waiting = await waitingAtDesk({ ...deps, storage: linking }, ASK);
    expect(statements).toEqual([
      { sql: "SELECT * FROM desk_waiting($1, $2, $3)", values: [EVENT, "d0", 2] },
    ]);
    expect(waiting).toMatchObject({
      value: [
        {},
        {
          id: "d2",
          player: { username: "omar", avatar: "owl", fullName: null },
          active: false,
          hold: null,
          photoUrl: null,
        },
      ],
    });
    expect(waiting.kind === "done" && waiting.value[0]).toEqual({
      id: "d1",
      kind: "item",
      name: { ar: null, en: "Hoodie" },
      reservedAt: AT.toISOString(),
      reservedUntil: LATER.toISOString(),
      ready: false,
      offered: false,
      offerUntil: null,
      rank: null,
      source: "shop",
      ...PHOTO,
      player: { username: "sara_88", avatar: "fox", fullName: "Sara Ahmed" },
      active: true,
      hold: "paused",
    });
  });

  it("answers the seat's refusals as the scan does", async () => {
    expect(await waitingAtDesk(fakePool(() => pgError("OP403")).deps, ASK)).toEqual({
      kind: "not_operator",
    });
    expect(await waitingAtDesk(fakePool(() => pgError("OA403")).deps, ASK)).toEqual({
      kind: "ability_off",
    });
  });
});

/** Answers the throttle's count with `recent` attempts, then the find with `rows`. */
const findPool = (recent: number, rows: Record<string, unknown>[]) =>
  fakePool((sql) => {
    if (sql.includes("count(")) {
      return [{ count: recent, retry_after: 60 }];
    }
    return sql.includes("desk_find") ? rows : [];
  });

describe("findAtDesk (FR-1848)", () => {
  const FIND = {
    operatorId: OPERATOR,
    eventId: EVENT,
    username: "sara_88",
    phone: null,
    requestId: "r1",
  };

  it("sends the username or the phone and answers the player, or null when nobody matches", async () => {
    const found = findPool(0, [
      { username: "sara_88", avatar: "fox", active: true, hold: null, redemption_id: null },
    ]);
    expect(await findAtDesk(found.deps, FIND)).toMatchObject({
      kind: "done",
      value: { kind: "found", player: { username: "sara_88" }, items: [] },
    });
    expect(found.statements.find((s) => s.sql.includes("desk_find"))).toEqual({
      sql: "SELECT * FROM desk_find($1, $2, $3, $4)",
      values: [EVENT, "sara_88", null, "r1"],
    });
    expect(
      await findAtDesk(findPool(0, []).deps, { ...FIND, username: null, phone: "+966512345678" }),
    ).toEqual({
      kind: "done",
      value: null,
    });
  });

  it("refuses the 31st find in the window before the database looks", async () => {
    const full = findPool(30, []);
    expect(await findAtDesk(full.deps, FIND)).toMatchObject({ kind: "throttled" });
    expect(full.statements.some((s) => s.sql.includes("desk_find"))).toBe(false);
    expect(full.statements.some((s) => s.sql.includes("INSERT INTO auth_throttle"))).toBe(false);
    const last = findPool(29, []);
    expect(await findAtDesk(last.deps, FIND)).toEqual({ kind: "done", value: null });
    expect(last.statements.some((s) => s.sql.includes("INSERT INTO auth_throttle"))).toBe(true);
  });
});

describe("handOver and cancelAtDesk", () => {
  it("answers a handover or an offer and logs it by id", async () => {
    const handed = fakePool(() => [{ status: "handed_over", offer_until: null, replayed: true }]);
    const { value, logged } = caller();
    expect(await handOver(handed.deps, REQUEST, value)).toEqual({
      kind: "done",
      value: { status: "handed_over", offerUntil: null, replayed: true },
    });
    expect(handed.statements).toEqual([
      { sql: "SELECT * FROM desk_hand_over($1)", values: ["d1"] },
    ]);
    const offered = fakePool(() => [{ status: "offered", offer_until: LATER, replayed: "no" }]);
    expect(await handOver(offered.deps, REQUEST, value)).toEqual({
      kind: "done",
      value: { status: "offered", offerUntil: LATER.toISOString(), replayed: false },
    });
    expect(logged).toEqual([
      ["desk.hand_over", { redemptionId: "d1", status: "handed_over", replayed: "true" }],
      ["desk.hand_over", { redemptionId: "d1", status: "offered", replayed: "false" }],
    ]);
  });

  it("logs nothing for a refused handover or cancel", async () => {
    const { value, logged } = caller();
    expect(await handOver(fakePool(() => pgError("RC409")).deps, REQUEST, value)).toEqual({
      kind: "not_ready",
    });
    expect(await cancelAtDesk(fakePool(() => pgError("OY409")).deps, REQUEST, value)).toEqual({
      kind: "self_handover",
    });
    expect(logged).toEqual([]);
  });

  it("cancels and logs it by id", async () => {
    const { deps, statements } = fakePool(() => [
      { redemption_id: "d1", status: "cancelled", replayed: true },
    ]);
    const { value, logged } = caller();
    expect(await cancelAtDesk(deps, REQUEST, value)).toEqual({
      kind: "done",
      value: { id: "d1", status: "cancelled", replayed: true },
    });
    expect(statements).toEqual([
      { sql: "SELECT * FROM operator_cancel_redemption($1)", values: ["d1"] },
    ]);
    expect(logged).toEqual([["desk.cancel", { redemptionId: "d1", replayed: "true" }]]);
    const again = fakePool(() => [{ redemption_id: "d1", status: "cancelled", replayed: 1 }]);
    expect(await cancelAtDesk(again.deps, REQUEST, caller().value)).toMatchObject({
      value: { replayed: false },
    });
  });
});

describe("the poll and the player's calls", () => {
  it("reads the desk's poll", async () => {
    const { deps, statements } = fakePool(() => [
      { status: "reserved", offered: true, offer_until: LATER },
    ]);
    expect(await offerState(deps, REQUEST)).toEqual({
      kind: "done",
      value: { status: "reserved", offered: true, offerUntil: LATER.toISOString() },
    });
    expect(statements).toEqual([{ sql: "SELECT * FROM desk_redemption($1)", values: ["d1"] }]);
    const quiet = fakePool(() => [{ status: "reserved", offered: "true", offer_until: null }]);
    expect(await offerState(quiet.deps, REQUEST)).toMatchObject({
      value: { offered: false, offerUntil: null },
    });
  });

  it("collects, accepts and declines the player's own reservation", async () => {
    const mine = { playerId: PLAYER, redemptionId: "d1" };
    const collect = fakePool(() => [{ until: LATER }]);
    expect(await startCollect(collect.deps, mine)).toEqual({
      kind: "done",
      value: { collectUntil: LATER.toISOString() },
    });
    expect(collect.statements).toEqual([
      { sql: "SELECT start_collect($1) AS until", values: ["d1"] },
    ]);
    const accept = fakePool(() => [{ replayed: true }]);
    expect(await acceptHandover(accept.deps, mine)).toEqual({
      kind: "done",
      value: { status: "handed_over", replayed: true },
    });
    expect(accept.statements).toEqual([
      { sql: "SELECT replayed FROM accept_handover($1)", values: ["d1"] },
    ]);
    expect(await acceptHandover(fakePool(() => []).deps, mine)).toMatchObject({
      value: { replayed: false },
    });
    const decline = fakePool(() => [{ declined: true }]);
    expect(await declineHandover(decline.deps, mine)).toEqual({
      kind: "done",
      value: { declined: true },
    });
    expect(decline.statements).toEqual([
      { sql: "SELECT decline_handover($1) AS declined", values: ["d1"] },
    ]);
    expect(await declineHandover(fakePool(() => []).deps, mine)).toMatchObject({
      value: { declined: false },
    });
    expect(await startCollect(fakePool(() => []).deps, mine)).toMatchObject({
      value: { collectUntil: null },
    });
  });

  it("reads My QR's items and whether to keep asking", async () => {
    const sale = {
      sale_id: "s1",
      event_id: EVENT,
      event_name_ar: "مهرجان",
      event_name_en: null,
      kind: "experience",
      name_ar: "جولة",
      name_en: null,
      price: 300,
      offer_until: LATER,
      balance_after: "700",
      desk_location_ar: null,
      desk_location_en: "Hall B",
      first_redemption: true,
      rules_ar: null,
      rules_en: "One each",
      just_bought: true,
      currency: GEMS,
      reward_id: "r1",
    };
    const { deps, statements } = fakePool((sql) => {
      if (sql.includes("my_desk_sales")) {
        return [
          sale,
          {
            ...sale,
            sale_id: "s2",
            first_redemption: false,
            desk_location_en: null,
            currency: null,
          },
        ];
      }
      if (sql.includes("my_desk_handovers")) {
        const at = new Date(LATER.getTime() - 60_000);
        return [
          { redemption_id: "d2", event_id: EVENT, sale_id: null, at },
          { redemption_id: "d3", event_id: EVENT, sale_id: "s3", at },
        ];
      }
      return sql.includes("my_desk_watch")
        ? [{ watch: true, now: LATER }]
        : [
            {
              redemption_id: "d1",
              event_id: EVENT,
              event_name_ar: "مهرجان",
              event_name_en: null,
              kind: "item",
              name_ar: null,
              name_en: "Hoodie",
              state: "offered",
              until: LATER,
            },
          ];
    });
    const offered = {
      id: "s1",
      eventId: EVENT,
      event: { ar: "مهرجان", en: null },
      rewardId: "r1",
      kind: "experience",
      name: { ar: "جولة", en: null },
      price: 300,
      offerUntil: LATER.toISOString(),
      balanceAfter: 700,
      desk: { ar: null, en: "Hall B" },
      rules: { ar: null, en: "One each" },
      justBought: true,
      currency: readEventTerms({ currency: GEMS }).currency,
    };
    expect(await myDeskItems(deps, PLAYER)).toEqual({
      items: [
        {
          id: "d1",
          eventId: EVENT,
          event: { ar: "مهرجان", en: null },
          kind: "item",
          name: { ar: null, en: "Hoodie" },
          state: "offered",
          until: LATER.toISOString(),
          source: "shop",
        },
      ],
      sales: [
        offered,
        { ...offered, id: "s2", desk: null, rules: null, currency: DEFAULT_TERMS.currency },
      ],
      watch: true,
      handedOver: [
        { id: "d2", eventId: EVENT, saleId: null, at: expect.stringMatching(/Z$/) },
        { id: "d3", eventId: EVENT, saleId: "s3", at: expect.stringMatching(/Z$/) },
      ],
      serverNow: LATER.toISOString(),
    });
    expect(statements.map((s) => s.sql)).toEqual([
      "SELECT * FROM my_desk_items()",
      "SELECT my_desk_watch() AS watch, now() AS now",
      "SELECT * FROM my_desk_handovers()",
      "SELECT * FROM my_desk_sales()",
    ]);
    const none = fakePool((sql) =>
      sql.includes("my_desk_watch") ? [{ watch: "yes", now: LATER }] : [],
    );
    expect(await myDeskItems(none.deps, PLAYER)).toEqual({
      items: [],
      sales: [],
      watch: false,
      handedOver: [],
      serverNow: LATER.toISOString(),
    });
  });

  it("throws when My QR's reads are refused, which they never should be", async () => {
    await expect(myDeskItems(fakePool(() => pgError("RN404")).deps, PLAYER)).rejects.toThrow(
      "my_desk_items refused: not_found",
    );
  });
});
