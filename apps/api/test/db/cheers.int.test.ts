import { randomBytes, randomUUID } from "node:crypto";
import { CHEERS_PER_MINUTE, CHEER_REACTIONS } from "@questify/shared";
import { Pool, type PoolClient } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { withRequestContext, type RequestContext } from "#src/db/context";
import {
  TEST_DATABASE_URL,
  addMember,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

type Row = Record<string, unknown>;
type Reading = Readonly<{
  enabled: boolean;
  switch: boolean;
  platformOn: boolean;
  live: Readonly<{ startedAt: string; endsAt: string }> | null;
}>;
type Scene = Readonly<{ shut: string | null; cheers?: Row | null }>;
type Player = Readonly<{ player: string; enrollment: string }>;

const refusal = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work;
    return "none";
  } catch (error) {
    const pg = error as { code?: string; detail?: string };
    const detail =
      pg.detail === undefined || pg.detail === "" || /^[0-9]/.test(pg.code ?? "")
        ? ""
        : `:${pg.detail}`;
    return `${pg.code}${detail}`;
  }
};
const hash = (): Buffer => randomBytes(32);

/**
 * Cheers in the database (T-509, migration 0090, ADR-377): who starts and stops a moment and every refusal, what ends a
 * live moment at once (the stop, either switch, the add-on, the event's end), the player's cheer with its refusals and the
 * per-minute limit under a race, the screen's scene (counts and sequence numbers only, never a player) and the running
 * list that a live moment takes over.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("cheers (database)", () => {
  let db: TestDatabase;
  let pool: Pool;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let ownerA = "";
  let editorA = "";
  let ownerB = "";
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    pool = new Pool({ connectionString: db.appUrl, max: 12 });
    ids = await seedTwoTenants(db.owner);
    ownerA = await addMember(db.owner, ids.orgA, "owner");
    editorA = await addMember(db.owner, ids.orgA, "editor");
    ownerB = await addMember(db.owner, ids.orgB, "owner");
  });
  afterAll(async () => {
    await pool.end();
    await db.close();
  });

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const query = async <T extends Row>(
    context: RequestContext,
    sql: string,
    values: unknown[] = [],
  ) => {
    const client: PoolClient = await pool.connect();
    try {
      return await withRequestContext(
        client,
        context,
        async () => (await client.query<T>(sql, values)).rows,
      );
    } finally {
      client.release();
    }
  };
  const team = (staff = ownerA, organizer = ids.orgA): RequestContext => ({
    organizerId: organizer,
    staffUserId: staff,
  });

  /** A live event of organizer A with the big-screen add-on (unless `addon` is false). */
  const newEvent = async (fields: Readonly<{ addon?: boolean }> = {}) => {
    counter += 1;
    const [event] = await owner<{ id: string }>(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, $2, 'Cheers Fest', 'live', now() - interval '2 hours', now() + interval '1 day') RETURNING id`,
      [ids.orgA, `CHR${counter}`],
    );
    if (fields.addon !== false) {
      await owner(
        "INSERT INTO event_entitlement (event_id, organizer_id, feature) VALUES ($1, $2, 'bigScreen')",
        [event?.id, ids.orgA],
      );
    }
    return event?.id ?? "";
  };
  const newPlayer = async (event: string, status = "active"): Promise<Player> => {
    counter += 1;
    const [player] = await owner<{ id: string }>(
      "INSERT INTO player (username, avatar) VALUES ($1, 'fox') RETURNING id",
      [`cheer_player_${counter}`],
    );
    await owner("INSERT INTO player_contact (player_id, email) VALUES ($1, $2)", [
      player?.id,
      `cheer${counter}@najd.sa`,
    ]);
    const [made] = await owner<{ id: string }>(
      "INSERT INTO enrollment (organizer_id, event_id, player_id, status) VALUES ($1, $2, $3, $4) RETURNING id",
      [ids.orgA, event, player?.id, status],
    );
    return { player: player?.id ?? "", enrollment: made?.id ?? "" };
  };
  const device = async (event: string, kind = "screen", quest: string | null = null) => {
    const pending = { secret: hash(), code: hash() };
    await query({}, "SELECT * FROM open_device_request($1, $2, $3, 'Chrome on Android')", [
      pending.secret,
      pending.code,
      kind,
    ]);
    const [claimed] = await query<{ id: string }>(
      team(),
      "SELECT team_claim_device($1, $2, $3, $4, 'Hall TV', $5) AS id",
      [pending.code, event, kind, quest, randomUUID()],
    );
    await query({}, "SELECT activate_device($1, $2)", [pending.secret, hash()]);
    return claimed?.id ?? "";
  };
  const read = async <T>(deviceId: string, fn: string): Promise<T> =>
    (await query<{ r: T }>({ deviceId }, `SELECT ${fn}() AS r`))[0]?.r as T;

  const reading = async (event: string, context = team()) =>
    (await query<{ r: Reading }>(context, "SELECT event_cheers($1) AS r", [event]))[0]
      ?.r as Reading;
  const start = async (event: string, minutes: number | null = 5, context = team()) =>
    (
      await query<{ r: Reading }>(context, "SELECT start_cheers_moment($1, $2, $3) AS r", [
        event,
        minutes,
        randomUUID(),
      ])
    )[0]?.r as Reading;
  const stop = async (event: string, context = team()) =>
    (
      await query<{ r: Reading }>(context, "SELECT stop_cheers_moment($1, $2) AS r", [
        event,
        randomUUID(),
      ])
    )[0]?.r as Reading;
  const cheer = (who: Player, event: string, reaction = "heart") =>
    query({ playerId: who.player }, "SELECT send_cheer($1, $2) AS r", [event, reaction]);
  const memberView = async (who: Player, event: string) =>
    (
      await query<{ r: Row | null }>({ playerId: who.player }, "SELECT member_cheers($1) AS r", [
        event,
      ])
    )[0]?.r ?? null;
  const scene = (screen: string) => read<Scene>(screen, "screen_cheers");
  const running = async (screen: string) => (await read<Row>(screen, "device_view"))["scenes"];
  const sentBy = async (who: Player) =>
    Number(
      (
        await owner<{ n: string }>("SELECT count(*) AS n FROM cheer WHERE enrollment_id = $1", [
          who.enrollment,
        ])
      )[0]?.n,
    );

  const cheersOf = async (event: string) =>
    Number(
      (
        await owner<{ n: string }>("SELECT count(*) AS n FROM cheer WHERE event_id = $1", [event])
      )[0]?.n,
    );
  const endedAgo = (event: string, ago: string) =>
    owner(
      `UPDATE cheers_moment SET started_at = now() - $2::interval - interval '5 minutes',
                                ends_at = now() - $2::interval WHERE event_id = $1`,
      [event, ago],
    );
  /** The retention sweep in the system seat (no context), as the lifecycle tick calls it. */
  const purge = async (batch: number) =>
    (await query<{ n: number }>({}, "SELECT cheers_purge($1) AS n", [batch]))[0]?.n;
  /** The job that moves settled cheers into the live moments' totals, as the lifecycle tick calls it. */
  const addUp = async () =>
    (await query<{ n: number }>({}, "SELECT cheers_add_up() AS n"))[0]?.n ?? 0;
  /** `count` cheers of one player, sent `ago`, past the per-minute limit. */
  const sentAgo = (event: string, fan: Player, reaction: string, count: number, ago: string) =>
    owner(
      `INSERT INTO cheer (organizer_id, event_id, enrollment_id, reaction, created_at)
       SELECT $1, $2, $3, $4, now() - $6::interval FROM generate_series(1, $5::int)`,
      [ids.orgA, event, fan.enrollment, reaction, count, ago],
    );
  const totals = async (screen: string) =>
    (await scene(screen)).cheers?.["totals"] as Record<string, number>;
  /** What the moment's row holds by now, and up to which cheer. */
  const heldTotal = async (event: string) =>
    (
      await owner<{ fire: number; upto: string }>(
        `SELECT coalesce((counted ->> 'fire')::int, 0) AS fire, counted_to AS upto FROM cheers_moment
         WHERE event_id = $1`,
        [event],
      )
    )[0];

  describe("starting and stopping a moment (FR-1841)", () => {
    it("starts for the owner, replaces the last moment with its cheers, stops, and audits both", async () => {
      const event = await newEvent();
      const fan = await newPlayer(event);
      expect((await reading(event)).live).toBeNull();
      const started = await start(event, 5);
      expect(started).toMatchObject({ enabled: true, switch: true, platformOn: true });
      const span = new Date(started.live?.endsAt ?? "").getTime() - Date.now();
      expect(span).toBeGreaterThan(4 * 60_000);
      expect(span).toBeLessThanOrEqual(5 * 60_000);
      await cheer(fan, event);
      expect(await sentBy(fan)).toBe(1);
      await start(event, 10);
      expect(await sentBy(fan)).toBe(0);
      expect((await reading(event, team(editorA))).live).not.toBeNull();
      expect((await stop(event)).live).toBeNull();
      expect((await stop(event)).live).toBeNull();
      const audit = await owner<{ action: string; after: Row | null; actor_id: string }>(
        "SELECT action, after, actor_id FROM audit_log WHERE event_id = $1 AND action LIKE 'cheers.%' ORDER BY id",
        [event],
      );
      expect(audit.map((row) => row.action)).toEqual([
        "cheers.start",
        "cheers.start",
        "cheers.stop",
      ]);
      expect(audit[0]?.after).toMatchObject({ minutes: 5 });
      expect(audit.every((row) => row.actor_id === ownerA)).toBe(true);
      expect(JSON.stringify(audit)).not.toContain(fan.player);
    });

    it("ends a moment when a pending finale starts, and starts none once the finale has begun", async () => {
      const event = await newEvent();
      await owner(
        "INSERT INTO finale (event_id, organizer_id, starts_at) VALUES ($1, $2, now() + interval '10 minutes')",
        [event, ids.orgA],
      );
      const live = (await start(event, 30)).live;
      const [timing] = await owner<{ gap: string }>(
        "SELECT (extract(epoch FROM (f.starts_at - m.ends_at)))::text AS gap FROM finale f JOIN cheers_moment m USING (event_id) WHERE f.event_id = $1",
        [event],
      );
      expect(live).not.toBeNull();
      expect(Number(timing?.gap)).toBe(0);
      const shorter = (await start(event, 5)).live;
      expect(new Date(shorter?.endsAt ?? 0).getTime() - Date.now()).toBeLessThan(5 * 60_000);
      await owner("UPDATE finale SET starts_at = now() - interval '1 minute' WHERE event_id = $1", [
        event,
      ]);
      expect(await refusal(start(event, 5))).toBe("CH409:finale_started");
    });

    it("refuses an editor, another tenant, a missing add-on, bad lengths and an event that is not live", async () => {
      const event = await newEvent();
      expect(await refusal(start(event, 5, team(editorA)))).toBe("CH403");
      expect(await refusal(stop(event, team(editorA)))).toBe("CH403");
      expect(await refusal(start(event, 5, team(ownerB, ids.orgB)))).toBe("AN404");
      expect(await refusal(stop(event, team(ownerB, ids.orgB)))).toBe("AN404");
      expect(await refusal(reading(event, team(ownerB, ids.orgB)))).toBe("AN404");
      for (const minutes of [0, -1, 31, null]) {
        expect(await refusal(start(event, minutes)), String(minutes)).toBe("CH422:minutes");
      }
      expect(await refusal(start(await newEvent({ addon: false }), 5))).toBe("BS403");
      const waiting = await newEvent();
      await owner(
        "UPDATE event SET status = 'scheduled', starts_at = now() + interval '1 day', ends_at = now() + interval '2 days' WHERE id = $1",
        [waiting],
      );
      expect(await refusal(start(waiting, 5))).toBe("CH409:not_live");
      expect(await owner("SELECT 1 FROM cheers_moment WHERE event_id = $1", [event])).toEqual([]);
    });

    it("refuses to start while the event's own switch or the platform's is off", async () => {
      const event = await newEvent();
      await owner(
        `UPDATE event SET config = jsonb_build_object('features', jsonb_build_object('cheers', false)) WHERE id = $1`,
        [event],
      );
      expect(await refusal(start(event, 5))).toBe("CH409:cheers_off");
      expect(await reading(event)).toMatchObject({ switch: false, platformOn: true });
      await owner(`UPDATE event SET config = '{}' WHERE id = $1`, [event]);
      await owner(
        `INSERT INTO platform_setting (key, value) VALUES ('features', '{"cheers": {"enabled": false}}')
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      );
      try {
        expect(await refusal(start(event, 5))).toBe("CH409:cheers_off");
        expect(await reading(event)).toMatchObject({ switch: true, platformOn: false });
      } finally {
        await owner("DELETE FROM platform_setting WHERE key = 'features'");
      }
    });
  });

  describe("what ends a live moment at once", () => {
    it("ends with the stop, the time, either switch, the add-on and the event's end", async () => {
      const event = await newEvent();
      const fan = await newPlayer(event);
      const screen = await device(event);
      const live = async () => (await reading(event)).live !== null;
      const seen = async () => [
        await live(),
        (await memberView(fan, event)) !== null,
        (await scene(screen)).cheers != null,
      ];
      await start(event, 5);
      expect(await seen()).toEqual([true, true, true]);
      await owner(
        "UPDATE cheers_moment SET started_at = now() - interval '10 seconds', ends_at = now() - interval '1 second' WHERE event_id = $1",
        [event],
      );
      expect(await seen()).toEqual([false, false, false]);
      for (const [change, undo] of [
        [
          `UPDATE event SET config = jsonb_build_object('features', jsonb_build_object('cheers', false)) WHERE id = $1`,
          `UPDATE event SET config = '{}' WHERE id = $1`,
        ],
        [
          "DELETE FROM event_entitlement WHERE event_id = $1",
          `INSERT INTO event_entitlement (event_id, organizer_id, feature) VALUES ($1, '${ids.orgA}', 'bigScreen')`,
        ],
        [
          "UPDATE event SET status = 'ended', ends_at = now() - interval '1 minute' WHERE id = $1",
          "UPDATE event SET status = 'live', ends_at = now() + interval '1 day' WHERE id = $1",
        ],
      ] as const) {
        await start(event, 5);
        expect(await live()).toBe(true);
        await owner(change, [event]);
        expect(
          (await memberView(fan, event)) === null && (await scene(screen)).cheers == null,
          change,
        ).toBe(true);
        await owner(undo, [event]);
        expect(await live(), `${change} undone`).toBe(true);
      }
    });
  });

  describe("sending a cheer", () => {
    it("takes each of the five reactions from an active member while a moment is live", async () => {
      const event = await newEvent();
      const fan = await newPlayer(event);
      expect(await refusal(cheer(fan, event))).toBe("CH409:not_live");
      await start(event, 5);
      for (const reaction of CHEER_REACTIONS) {
        expect(await cheer(fan, event, reaction)).toEqual([{ r: { sent: true } }]);
      }
      expect(await sentBy(fan)).toBe(5);
      expect(await memberView(fan, event)).toHaveProperty("endsAt");
    });

    it("refuses a stranger, a removed member, a team seat, a device and an unknown reaction alike or plainly", async () => {
      const event = await newEvent();
      const other = await newEvent();
      const fan = await newPlayer(event);
      const stranger = await newPlayer(other);
      const removed = await newPlayer(event, "removed");
      await start(event, 5);
      for (const who of [stranger, removed]) {
        expect(await refusal(cheer(who, event))).toBe("CH404");
        expect(await memberView(who, event)).toBeNull();
      }
      expect(await refusal(query(team(), "SELECT send_cheer($1, 'heart')", [event]))).toBe("CH404");
      expect(
        await refusal(
          query({ deviceId: await device(event) }, "SELECT send_cheer($1, 'heart')", [event]),
        ),
      ).toBe("CH404");
      expect(await refusal(query({}, "SELECT send_cheer($1, 'heart')", [event]))).toBe("CH404");
      for (const reaction of ["", "Heart", "poop", "heart; DROP TABLE cheer"]) {
        expect(await refusal(cheer(fan, event, reaction)), reaction).toBe("CH422");
      }
      expect(
        await refusal(query({ playerId: fan.player }, "SELECT send_cheer($1, NULL)", [event])),
      ).toBe("CH422");
      expect(await sentBy(fan)).toBe(0);
    });

    it("stops at the per-minute limit with the seconds to wait, and frees a slot as the minute passes", async () => {
      const event = await newEvent();
      const fan = await newPlayer(event);
      const other = await newPlayer(event);
      await start(event, 30);
      for (let sent = 0; sent < CHEERS_PER_MINUTE; sent += 1) {
        await cheer(fan, event);
      }
      const over = await refusal(cheer(fan, event));
      expect(over).toMatch(/^CH429:([1-9]|[1-5][0-9]|60)$/);
      expect(await sentBy(fan)).toBe(CHEERS_PER_MINUTE);
      await cheer(other, event);
      await owner(
        "UPDATE cheer SET created_at = now() - interval '61 seconds' WHERE id = (SELECT min(id) FROM cheer WHERE enrollment_id = $1)",
        [fan.enrollment],
      );
      await cheer(fan, event);
      expect(await refusal(cheer(fan, event))).toMatch(/^CH429/);
      expect(await sentBy(fan)).toBe(CHEERS_PER_MINUTE + 1);
    });

    it("never lets taps at once pass the limit", async () => {
      const event = await newEvent();
      const fan = await newPlayer(event);
      await start(event, 30);
      const results = await Promise.all(
        Array.from({ length: CHEERS_PER_MINUTE + 12 }, () => refusal(cheer(fan, event))),
      );
      expect(results.filter((result) => result === "none")).toHaveLength(CHEERS_PER_MINUTE);
      expect(results.filter((result) => result.startsWith("CH429"))).toHaveLength(12);
      expect(await sentBy(fan)).toBe(CHEERS_PER_MINUTE);
    });

    it("keeps the five names and the limit the shared package shows", async () => {
      const [names] = await owner<{ names: string[]; limit: number }>(
        "SELECT cheers_reactions() AS names, cheers_per_minute() AS limit",
      );
      expect(names?.names).toEqual([...CHEER_REACTIONS]);
      expect(names?.limit).toBe(CHEERS_PER_MINUTE);
    });

    it("removes a player's cheers with the enrollment", async () => {
      const event = await newEvent();
      const fan = await newPlayer(event);
      await start(event, 5);
      await cheer(fan, event);
      await owner("DELETE FROM enrollment WHERE id = $1", [fan.enrollment]);
      expect(await owner("SELECT 1 FROM cheer WHERE event_id = $1", [event])).toEqual([]);
    });

    it("purges a moment's cheers 3 days after it ended, in batches, and keeps the rest (T-509 review)", async () => {
      const [old, recent, live] = [await newEvent(), await newEvent(), await newEvent()];
      for (const event of [old, recent, live]) {
        const fans = [await newPlayer(event), await newPlayer(event)];
        await start(event, 5);
        for (const fan of fans) {
          await cheer(fan, event, "fire");
          await cheer(fan, event, "star");
        }
      }
      await endedAgo(old, "3 days 1 minute");
      await endedAgo(recent, "2 days 23 hours");
      // A batch of 1 takes one row; the next calls take the rest until nothing is due.
      expect(await purge(1)).toBe(1);
      expect(await cheersOf(old)).toBe(3);
      let calls = 0;
      while ((await purge(5000)) !== 0) calls += 1;
      expect(calls).toBeGreaterThan(0);
      expect(await cheersOf(old)).toBe(0);
      expect(await cheersOf(recent)).toBe(4);
      expect(await cheersOf(live)).toBe(4);
      expect(await owner("SELECT 1 FROM cheers_moment WHERE event_id = $1", [old])).toHaveLength(1);
    });

    it("purges one event a call, the oldest ended moment first, and never reaches a live moment (T-509 review)", async () => {
      const [older, old, live] = [await newEvent(), await newEvent(), await newEvent()];
      for (const event of [older, old, live]) {
        const fan = await newPlayer(event);
        await start(event, 5);
        await cheer(fan, event, "fire");
        await cheer(fan, event, "star");
      }
      await endedAgo(older, "5 days");
      await endedAgo(old, "4 days");
      expect(await purge(5000)).toBe(2);
      expect([await cheersOf(older), await cheersOf(old)]).toEqual([0, 2]);
      expect(await purge(5000)).toBe(2);
      expect(await cheersOf(old)).toBe(0);
      expect(await purge(5000)).toBe(0);
      expect(await cheersOf(live)).toBe(2);
    });
  });

  describe("the big screen's scene", () => {
    it("is shut without the add-on, empty without a moment, and counts and numbers cheers while live", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const fans = [await newPlayer(event), await newPlayer(event)];
      expect(await scene(screen)).toEqual({ shut: null, cheers: null });
      await start(event, 5);
      await cheer(fans[0] as Player, event, "heart");
      await cheer(fans[0] as Player, event, "heart");
      await cheer(fans[1] as Player, event, "fire");
      const live = (await scene(screen)).cheers as {
        endsAt: string;
        totals: Record<string, number>;
        recent: { seq: number; reaction: string }[];
      };
      expect(live.totals).toEqual({ heart: 2, applause: 0, fire: 1, star: 0, party: 0 });
      expect(live.recent.map((entry) => entry.reaction)).toEqual(["heart", "heart", "fire"]);
      const seqs = live.recent.map((entry) => entry.seq);
      expect(seqs).toEqual(seqs.toSorted((a, b) => a - b));
      expect(Object.keys(live).toSorted()).toEqual(["endsAt", "recent", "totals"]);
      expect(Object.keys(live.recent[0] ?? {}).toSorted()).toEqual(["reaction", "seq"]);
      expect(JSON.stringify(live)).not.toContain(fans[0]?.player);
      await owner("DELETE FROM event_entitlement WHERE event_id = $1", [event]);
      expect(await scene(screen)).toEqual({ shut: "feature_off" });
    });

    it("sends only the newest 40 cheers, in order, while the totals count them all", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const fan = await newPlayer(event);
      await start(event, 5);
      await owner(
        `INSERT INTO cheer (organizer_id, event_id, enrollment_id, reaction)
         SELECT $1, $2, $3, 'star' FROM generate_series(1, 55)`,
        [ids.orgA, event, fan.enrollment],
      );
      const live = (await scene(screen)).cheers as {
        totals: Record<string, number>;
        recent: { seq: number }[];
      };
      expect(live.totals["star"]).toBe(55);
      expect(live.recent).toHaveLength(40);
      const seqs = live.recent.map((entry) => entry.seq);
      expect(seqs).toEqual(seqs.toSorted((a, b) => a - b));
      expect(seqs[39]).toBe(
        Number((await owner<{ m: string }>("SELECT max(id) AS m FROM cheer"))[0]?.m),
      );
    });

    it("runs alone while a moment is live and gives the screen back when it stops", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const before = await running(screen);
      expect(before).not.toEqual(["cheers"]);
      await start(event, 5);
      expect(await running(screen)).toEqual(["cheers"]);
      await stop(event);
      expect(await running(screen)).toEqual(before);
    });

    it("answers a station, an unknown device and no device with the device refusal", async () => {
      const event = await newEvent();
      const [quest] = await owner<{ id: string }>(
        `INSERT INTO quest (event_id, category_id, type, title_en, points, verification)
         SELECT $1, c.id, 'scan_qr', 'Gate', 10, ARRAY['screen_qr', 'kiosk'] FROM category c
         WHERE c.event_id = $1 LIMIT 1 RETURNING id`,
        [event],
      );
      const station = await device(event, "station", quest?.id ?? null);
      await start(event, 5);
      expect(await refusal(read(station, "screen_cheers"))).toBe("DV401");
      expect(await refusal(read(randomUUID(), "screen_cheers"))).toBe("DV401");
      expect(await refusal(query({}, "SELECT screen_cheers()"))).toBe("DV401");
    });

    it("never shows another event's cheers", async () => {
      const event = await newEvent();
      const other = await newEvent();
      const screen = await device(event);
      const fan = await newPlayer(other);
      await start(other, 5);
      await cheer(fan, other);
      expect(await scene(screen)).toEqual({ shut: null, cheers: null });
    });
  });

  describe("the running total of a moment (migration 0207)", () => {
    beforeEach(async () => {
      // The job takes every live moment: end what the tests before left running.
      await owner("UPDATE cheers_moment SET ends_at = greatest(started_at, now())");
    });

    it("keeps a running total that always equals the count of the whole moment", async () => {
      const [event, elsewhere] = [await newEvent(), await newEvent()];
      const screen = await device(event);
      const [fan, other] = [await newPlayer(event), await newPlayer(elsewhere)];
      await start(event, 5);
      await start(elsewhere, 5);
      await sentAgo(elsewhere, other, "fire", 9, "1 minute");
      await sentAgo(event, fan, "fire", 7, "1 minute");
      await sentAgo(event, fan, "star", 2, "1 minute");
      await sentAgo(event, fan, "fire", 1, "5 seconds");
      const none = { heart: 0, applause: 0, fire: 0, star: 0, party: 0 };
      expect(await totals(screen)).toEqual({ ...none, fire: 8, star: 2 });
      // Two moments move; the cheer of 5 seconds ago is not settled and stays out of the row, not out of the scene.
      expect(await addUp()).toBe(2);
      expect((await heldTotal(event))?.fire).toBe(7);
      expect(await totals(screen)).toEqual({ ...none, fire: 8, star: 2 });
      // Nothing new has settled, so nothing moves.
      expect(await addUp()).toBe(0);
      await cheer(fan, event, "heart");
      expect(await totals(screen)).toEqual({ ...none, heart: 1, fire: 8, star: 2 });
      // The rest settles, and is added to what was there.
      await owner(
        "UPDATE cheer SET created_at = created_at - interval '1 minute' WHERE event_id = $1",
        [event],
      );
      expect(await addUp()).toBe(1);
      expect((await heldTotal(event))?.fire).toBe(8);
      expect(await totals(screen)).toEqual({ ...none, heart: 1, fire: 8, star: 2 });
    });

    it("drops the running total with the cheers it counted: the next moment and a deleted player", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const [fan, leaving] = [await newPlayer(event), await newPlayer(event)];
      await start(event, 5);
      await sentAgo(event, fan, "fire", 3, "1 minute");
      await sentAgo(event, leaving, "fire", 2, "1 minute");
      expect(await addUp()).toBe(1);
      expect((await totals(screen))["fire"]).toBe(5);
      // The newest counted cheer goes with its player: the scene counts again, and so does the next run.
      await owner("DELETE FROM enrollment WHERE id = $1", [leaving.enrollment]);
      expect((await totals(screen))["fire"]).toBe(3);
      expect(await addUp()).toBe(1);
      expect((await heldTotal(event))?.fire).toBe(3);
      expect((await totals(screen))["fire"]).toBe(3);
      await start(event, 5);
      expect((await totals(screen))["fire"]).toBe(0);
      await cheer(fan, event, "fire");
      expect((await totals(screen))["fire"]).toBe(1);
    });

    it("leaves a moment that another run holds, and one that has ended, alone", async () => {
      const [event, ended] = [await newEvent(), await newEvent()];
      await start(event, 5);
      await start(ended, 5);
      await sentAgo(event, await newPlayer(event), "fire", 2, "1 minute");
      await sentAgo(ended, await newPlayer(ended), "fire", 2, "1 minute");
      await endedAgo(ended, "1 second");
      await owner("BEGIN");
      await owner("SELECT 1 FROM cheers_moment WHERE event_id = $1 FOR UPDATE", [event]);
      expect(await addUp()).toBe(0);
      await owner("COMMIT");
      expect(await addUp()).toBe(1);
      expect((await heldTotal(ended))?.fire).toBe(0);
    });

    it("costs the same to read however many cheers the moment has", async () => {
      const event = await newEvent();
      const screen = await device(event);
      const fan = await newPlayer(event);
      await start(event, 5);
      /** The database pages one read of the scene touches: work, which no busy machine and no plan's name changes. */
      const pagesRead = async (): Promise<number> => {
        const client = await pool.connect();
        try {
          return await withRequestContext(client, { deviceId: screen }, async () => {
            // The first call of a connection also loads the catalog.
            await client.query("SELECT screen_cheers()");
            const { rows } = await client.query<{
              "QUERY PLAN": { Plan: Record<string, number> }[];
            }>("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT screen_cheers()");
            const plan = rows[0]?.["QUERY PLAN"][0]?.Plan ?? {};
            return (plan["Shared Hit Blocks"] ?? 0) + (plan["Shared Read Blocks"] ?? 0);
          });
        } finally {
          client.release();
        }
      };
      const cheered = async (count: number) => {
        await sentAgo(event, fan, "fire", count, "1 minute");
        await sentAgo(event, fan, "star", 100, "1 second");
        await owner("ANALYZE cheer");
        const counting = await pagesRead();
        expect(await addUp()).toBe(1);
        return { counting, added: await pagesRead() };
      };
      const small = await cheered(2000);
      const large = await cheered(30_000);
      // Counting the whole moment reads more with every cheer; with the running total it does not.
      expect(large.counting).toBeGreaterThan(small.counting + 200);
      expect(large.added).toBeLessThan(small.added + 20);
    });
  });
});
