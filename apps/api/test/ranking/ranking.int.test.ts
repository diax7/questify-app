import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { LightMyRequestResponse } from "fastify";
import { Client, Pool } from "pg";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createQuestCodeKey, questCode } from "#src/quests/qr";
import { createRanking, type Ranking } from "#src/ranking/ranking";
import {
  createRankingRedis,
  createRankingStore,
  type RankingRedis,
  type RankingStore,
} from "#src/ranking/store";
import {
  createStaff,
  signInFully,
  startApp,
  testConfig,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import {
  TEST_DATABASE_URL,
  addMember,
  createTestDatabase,
  type TestDatabase,
} from "#test/support/test-db";
import { TEST_REDIS_URL, createTestRedis } from "#test/support/test-redis";

type View = {
  rows: { rank: number; username: string; fullName: string | null; score: number; isMe: boolean }[];
  me: {
    rank: number;
    username: string;
    fullName: string | null;
    score: number;
    nextScore: number | null;
  } | null;
  total: number;
  names: string;
};

const fullNames = (seen: View) =>
  Object.fromEntries(seen.rows.map((row) => [row.username, row.fullName]));
const names = (seen: View) => seen.rows.map((row) => row.username);

/**
 * Rankings over HTTP (T-106): the completion answer's rank, the ranking route, exclusions, the owner's switch, and the
 * answers when Redis is down or its copy is gone.
 */
describe.skipIf(TEST_DATABASE_URL === undefined || TEST_REDIS_URL === undefined)(
  "rankings over HTTP",
  () => {
    let db: TestDatabase;
    let redis: RankingRedis;
    let dead: RankingRedis;
    let store: RankingStore;
    let test: TestApp;
    let down: TestApp;
    let repairs: Ranking;
    let pool: Pool;
    let organizer: string;
    let counter = 0;

    beforeAll(async () => {
      db = await createTestDatabase();
      redis = await createTestRedis();
      store = createRankingStore(redis);
      // Never connected and no offline queue: every command fails at once, as when Redis is down.
      dead = createRankingRedis({ url: "redis://127.0.0.1:1", disableOfflineQueue: true });
      test = await startApp(db, false, {}, { rankingStore: store });
      down = await startApp(db, false, {}, { rankingStore: createRankingStore(dead) });
      pool = new Pool({ connectionString: db.appUrl, max: 2 });
      repairs = createRanking({ pool, store, log: () => undefined });
      const [made] = (
        await db.owner.query<{ id: string }>(
          "INSERT INTO organizer (name, slug) VALUES ('Rank Org', 'rank-org') RETURNING id",
        )
      ).rows;
      organizer = made?.id ?? "";
    });
    afterAll(async () => {
      await test.close();
      await down.close();
      await pool.end();
      await redis.close();
      await db.close();
    });

    const owner = async <T extends Record<string, unknown>>(sql: string, values: unknown[] = []) =>
      (await db.owner.query<T>(sql, values)).rows;

    const newEvent = async (): Promise<string> => {
      counter += 1;
      const [event] = await owner<{ id: string }>(
        `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
         VALUES ($1, $2, 'Rank Fest', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
        [organizer, `HTTP${counter}`],
      );
      return event?.id ?? "";
    };

    /** A player enrolled in the event, with a live bearer session. */
    const newPlayer = async (
      event: string,
      email?: string,
    ): Promise<{ id: string; token: string; enrollment: string }> => {
      counter += 1;
      const [player] = await owner<{ id: string }>(
        "INSERT INTO player (username) VALUES ($1) RETURNING id",
        [`climber_${counter}`],
      );
      const id = player?.id ?? "";
      await owner("INSERT INTO player_contact (player_id, email) VALUES ($1, $2)", [
        id,
        email ?? `climber${counter}@najd.sa`,
      ]);
      const token = randomBytes(32).toString("base64url");
      await owner(
        "INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
        [id, createHash("sha256").update(token).digest()],
      );
      const [enrollment] = await owner<{ id: string }>(
        "INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3) RETURNING id",
        [organizer, event, id],
      );
      return { id, token, enrollment: enrollment?.id ?? "" };
    };

    const newQuest = async (event: string, points: number): Promise<string> => {
      const [general] = await owner<{ id: string }>("SELECT id FROM category WHERE event_id = $1", [
        event,
      ]);
      const [quest] = await owner<{ id: string }>(
        `INSERT INTO quest (event_id, category_id, type, title_en, points, repeat_cap, type_config)
         VALUES ($1, $2, 'enter_code', 'Climb', $3, 20, '{"code":"CLIMB"}') RETURNING id`,
        [event, general?.id, points],
      );
      return quest?.id ?? "";
    };

    const complete = (token: string, quest: string, app: TestApp = test) =>
      app.app.inject({
        method: "POST",
        url: `/v1/quests/${quest}/complete`,
        headers: { authorization: `Bearer ${token}`, "idempotency-key": randomUUID() },
        payload: { proof: { type: "code", code: "CLIMB" } },
      });

    const ranking = (
      token: string | undefined,
      event: string,
      app: TestApp = test,
    ): Promise<LightMyRequestResponse> =>
      app.app.inject({
        method: "GET",
        url: `/v1/events/${event}/ranking`,
        headers: token === undefined ? {} : { authorization: `Bearer ${token}` },
      });
    const view = async (token: string, event: string, app: TestApp = test) => {
      const response = await ranking(token, event, app);
      expect(response.statusCode).toBe(200);
      return response.json<View>();
    };
    const usernamesOf = async (players: readonly { id: string }[]) => {
      const found: string[] = [];
      for (const player of players) {
        found.push(await usernameOf(player.id));
      }
      return found;
    };
    const usernameOf = async (player: string) =>
      (await owner<{ username: string }>("SELECT username FROM player WHERE id = $1", [player]))[0]
        ?.username ?? "";

    describe("after a completion", () => {
      it("answers the player's new place", async () => {
        const event = await newEvent();
        const [ten, twenty] = [await newQuest(event, 10), await newQuest(event, 20)];
        const a = await newPlayer(event);
        const b = await newPlayer(event);
        expect((await complete(a.token, ten)).json()).toMatchObject({ score: 10, rank: 1 });
        expect((await complete(b.token, twenty)).json()).toMatchObject({ score: 20, rank: 1 });
        expect((await complete(a.token, ten)).json()).toMatchObject({ score: 20, rank: 2 });
      });

      it("makes at most 5 PostgreSQL statements and one ranking store call for a QR scan (T-804c)", async () => {
        const event = await newEvent();
        const [general] = await owner<{ id: string }>(
          "SELECT id FROM category WHERE event_id = $1",
          [event],
        );
        const [scan] = await owner<{ id: string }>(
          `INSERT INTO quest (event_id, category_id, type, title_en, points, repeat_cap, type_config)
           VALUES ($1, $2, 'scan_qr', 'Gate', 5, 20, '{}') RETURNING id`,
          [event, general?.id],
        );
        const quest = scan?.id ?? "";
        const code = questCode(createQuestCodeKey(testConfig().qrSecret), quest, 1);
        const scanAs = (token: string) =>
          test.app.inject({
            method: "POST",
            url: `/v1/quests/${quest}/complete`,
            headers: { authorization: `Bearer ${token}`, "idempotency-key": randomUUID() },
            payload: { proof: { type: "qr", code } },
          });
        const [a, b] = [await newPlayer(event), await newPlayer(event)];
        const [shape] = await owner<{ multi: boolean }>(
          "SELECT event_multi_day(e) AS multi FROM event e WHERE e.id = $1",
          [event],
        );
        const multiDay = shape?.multi === true;
        // The event's first completion builds its copy; the budget is for every completion after it.
        expect((await scanAs(a.token)).statusCode).toBe(200);
        const statements = vi.spyOn(Client.prototype, "query");
        const calls = (
          ["upsert", "upsertRead", "remove", "read", "rebuild", "builtAt"] as const
        ).map((name) => vi.spyOn(store, name));
        try {
          const answer = await scanAs(b.token);
          expect(answer.json()).toMatchObject({ score: 5, rank: 2 });
          expect(statements.mock.calls.length).toBeLessThanOrEqual(5);
          // A multi-day event also writes its day's board: the second Redis call (ADR-673).
          expect(calls.map((spy) => spy.mock.calls.length)).toEqual([
            multiDay ? 1 : 0,
            1,
            0,
            0,
            0,
            0,
          ]);
        } finally {
          statements.mockRestore();
          for (const spy of calls) {
            spy.mockRestore();
          }
        }
      });

      it("answers a null place when Redis cannot be written, and marks the event for repair", async () => {
        const event = await newEvent();
        const a = await newPlayer(event);
        const answer = await complete(a.token, await newQuest(event, 5), down);
        expect(answer.statusCode).toBe(200);
        expect(answer.json()).toMatchObject({ score: 5, rank: null });
        expect(
          await owner("SELECT 1 FROM ranking_repair WHERE event_id = $1", [event]),
        ).toHaveLength(1);
        await repairs.repairDue();
        expect((await view(a.token, event)).me).toMatchObject({ rank: 1, score: 5 });
      });
    });

    /** An event that asks the Full name field, with four players who played and how each was told. */
    const namedEvent = async (display: string, audience: string) => {
      const event = await newEvent();
      const quest = await newQuest(event, 10);
      const [field] = await owner<{ id: string }>(
        `INSERT INTO event_join_field (organizer_id, event_id, kind, position)
         VALUES ($1, $2, 'full_name', 0) RETURNING id`,
        [organizer, event],
      );
      const players = {
        told: await newPlayer(event),
        untold: await newPlayer(event),
        staffOnly: await newPlayer(event),
        noName: await newPlayer(event),
        reader: await newPlayer(event),
      };
      const give = async (
        player: { enrollment: string },
        notice: string | null,
        name: string | null,
      ) => {
        await owner("UPDATE enrollment SET name_notice = $2 WHERE id = $1", [
          player.enrollment,
          notice,
        ]);
        if (name !== null) {
          await owner(
            `INSERT INTO join_answer (enrollment_id, field_id, organizer_id, event_id, value)
             VALUES ($1, $2, $3, $4, $5)`,
            [player.enrollment, field?.id, organizer, event, name],
          );
        }
      };
      await give(players.told, "everyone", "Sara Ahmed");
      await give(players.untold, null, "Layla Hassan");
      await give(players.staffOnly, "staff", "Khalid Omar");
      await give(players.noName, "everyone", null);
      await give(players.reader, "everyone", "Reader Person");
      await owner("UPDATE event SET name_display = $2, name_audience = $3 WHERE id = $1", [
        event,
        display,
        audience,
      ]);
      for (const player of Object.values(players)) {
        await complete(player.token, quest);
      }
      return { event, players };
    };
    describe("full names (T-615, FR-1842, ADR-400)", () => {
      for (const [label, source] of [
        ["from Redis", () => test],
        ["from PostgreSQL when Redis is down", () => down],
      ] as const) {
        it(`names only the players who were told, ${label}`, async () => {
          const { event, players } = await namedEvent("both", "everyone");
          const seen = await view(players.reader.token, event, source());
          expect(seen.names).toBe("both");
          const byUsername = fullNames(seen);
          expect(byUsername[await usernameOf(players.told.id)]).toBe("Sara Ahmed");
          expect(byUsername[await usernameOf(players.untold.id)]).toBeNull();
          expect(byUsername[await usernameOf(players.staffOnly.id)]).toBeNull();
          expect(byUsername[await usernameOf(players.noName.id)]).toBeNull();
          expect(byUsername[await usernameOf(players.reader.id)]).toBe("Reader Person");
          const body = JSON.stringify(seen);
          expect(body).not.toMatch(/Layla|Khalid/);
        });
      }

      it("names nobody while only the staff are to see the name, or the event shows usernames", async () => {
        for (const [display, audience] of [
          ["both", "staff"],
          ["full_name", "staff"],
          ["username", "everyone"],
        ] as const) {
          const { event, players } = await namedEvent(display, audience);
          const response = await ranking(players.reader.token, event);
          const body = response.body;
          expect(response.statusCode).toBe(200);
          expect(body, `${display}/${audience}`).not.toMatch(/Sara|Layla|Khalid|Reader Person/);
          const seen = response.json<View>();
          expect(seen.names).toBe("username");
          expect(seen.rows.every((row) => row.fullName === null)).toBe(true);
        }
      });

      it("shows a player outside the top ten their own full name in their own row, as others see it", async () => {
        const { event, players } = await namedEvent("full_name", "everyone");
        const quest = await newQuest(event, 50);
        for (const player of [players.told, players.untold, players.staffOnly, players.noName]) {
          await complete(player.token, quest);
        }
        const extras = [];
        for (let n = 0; n < 8; n += 1) {
          const extra = await newPlayer(event);
          await complete(extra.token, quest);
          extras.push(extra);
        }
        const seen = await view(players.reader.token, event);
        expect(seen.rows).toHaveLength(10);
        expect(seen.me).toMatchObject({ fullName: "Reader Person" });
      });

      it("keeps the names in an answer without scores, and still no score", async () => {
        const { event, players } = await namedEvent("both", "everyone");
        await owner(
          `UPDATE event SET config = jsonb_set(coalesce(config, '{}'::jsonb), '{layout}',
             '{"looks":{"ranking":{"layout":"list","scores":"rank_only"}}}'::jsonb) WHERE id = $1`,
          [event],
        );
        const response = await ranking(players.reader.token, event);
        const seen = response.json<View & { scores: boolean }>();
        expect(seen.scores).toBe(false);
        expect(seen.names).toBe("both");
        expect(fullNames(seen)[await usernameOf(players.told.id)]).toBe("Sara Ahmed");
        expect(response.body).not.toMatch(/"score"|nextScore/);
      });

      it("answers a stranger with the same refusal as before and no name", async () => {
        const { event } = await namedEvent("both", "everyone");
        const stranger = await newPlayer(await newEvent());
        const refused = await ranking(stranger.token, event);
        expect(refused.statusCode).toBeGreaterThanOrEqual(400);
        expect(refused.body).not.toMatch(/Sara|Layla|Khalid/);
        expect((await ranking(undefined, event)).statusCode).toBe(401);
      });
    });

    describe("the ranking route", () => {
      it("shows the top 10 and the caller's own place, ties going to who reached the points first", async () => {
        const event = await newEvent();
        const quest = await newQuest(event, 10);
        const players = [];
        for (let n = 0; n < 12; n += 1) {
          players.push(await newPlayer(event));
        }
        for (const [index, player] of players.entries()) {
          await complete(player.token, quest);
          if (index < 3) {
            await complete(player.token, quest);
          }
        }
        const last = players[11];
        const seen = await view(last?.token ?? "", event);
        expect(seen.total).toBe(12);
        expect(seen.rows).toHaveLength(10);
        expect(seen.rows.map((row) => row.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        expect(names(seen).slice(0, 4)).toEqual(await usernamesOf(players.slice(0, 4)));
        expect(seen.me).toEqual({
          rank: 12,
          username: await usernameOf(last?.id ?? ""),
          fullName: null,
          avatar: "falcon",
          equipment: { character: null, frame: null, title: null },
          level: 1,
          score: 10,
          nextScore: 10,
        });
        expect(seen.rows.some((row) => row.isMe)).toBe(false);
        // Only the username and avatar of another player are ever shown (FR-120).
        for (const row of seen.rows) {
          expect(Object.keys(row).toSorted()).toEqual([
            "avatar",
            "equipment",
            "fullName",
            "hidden",
            "isMe",
            "level",
            "rank",
            "score",
            "username",
          ]);
          expect(row.fullName).toBeNull();
        }
        const first = await view(players[0]?.token ?? "", event);
        expect(first.rows[0]).toMatchObject({ rank: 1, isMe: true, score: 20 });
      });

      it("says the points of the player directly before, also where the top 10 does not reach", async () => {
        const event = await newEvent();
        const players: { token: string }[] = [];
        for (let points = 120; points > 0; points -= 10) {
          const player = await newPlayer(event);
          players.push(player);
          await complete(player.token, await newQuest(event, points));
        }
        const next = async (index: number, app: TestApp = test) => {
          const { me } = await view(players[index]?.token ?? "", event, app);
          return [me?.rank, me?.score, me?.nextScore];
        };
        for (const app of [test, down]) {
          expect(await next(0, app)).toEqual([1, 120, null]);
          expect(await next(1, app)).toEqual([2, 110, 120]);
          expect(await next(11, app)).toEqual([12, 10, 20]);
        }
      });

      it("gives no place to a player with no points", async () => {
        const event = await newEvent();
        const a = await newPlayer(event);
        await complete(a.token, await newQuest(event, 3));
        const idle = await newPlayer(event);
        expect(await view(idle.token, event)).toMatchObject({ me: null, total: 1 });
      });

      it("drops a banned player at once, and keeps them out", async () => {
        const event = await newEvent();
        const quest = await newQuest(event, 10);
        const reader = await newPlayer(event);
        const banned = await newPlayer(event);
        await complete(reader.token, quest);
        await complete(banned.token, quest);
        await complete(banned.token, quest);
        expect((await view(reader.token, event)).me?.rank).toBe(2);
        await owner("UPDATE enrollment SET status = 'banned' WHERE id = $1", [banned.enrollment]);
        const after = await view(reader.token, event);
        expect(names(after)).toEqual([await usernameOf(reader.id)]);
        expect(after).toMatchObject({ me: { rank: 1 }, total: 1 });
        expect(await view(reader.token, event)).toMatchObject({ me: { rank: 1 }, total: 1 });
      });

      it("drops the organizer's new team member once the repair runs (FR-1014)", async () => {
        const event = await newEvent();
        const quest = await newQuest(event, 10);
        const reader = await newPlayer(event);
        await complete(reader.token, quest);
        const staffEmail = `staff${counter}@rank.test`;
        const staffer = await newPlayer(event, staffEmail);
        await complete(staffer.token, quest);
        await complete(staffer.token, quest);
        expect((await view(reader.token, event)).me?.rank).toBe(2);
        const staffId = await createStaff(db.owner, { email: staffEmail, passwordHash: "unused" });
        await owner(
          "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'editor')",
          [organizer, staffId],
        );
        await repairs.repairDue();
        expect(await view(reader.token, event)).toMatchObject({ me: { rank: 1 }, total: 1 });
      });

      it("refuses a stranger, an unknown token and a missing event", async () => {
        const event = await newEvent();
        const stranger = await newPlayer(await newEvent());
        const refused = await ranking(stranger.token, event);
        expect(refused.statusCode).toBe(403);
        expect(refused.json()).toMatchObject({ code: "not_enrolled" });
        expect((await ranking(undefined, event)).statusCode).toBe(401);
        expect((await ranking(stranger.token, randomUUID())).statusCode).toBe(404);
        expect(
          (
            await test.app.inject({
              method: "GET",
              url: "/v1/events/not-a-uuid/ranking",
              headers: { authorization: `Bearer ${stranger.token}` },
            })
          ).statusCode,
        ).toBe(400);
      });

      it("leaves the board alone when the reader loses their place in the middle of a read", async () => {
        const event = await newEvent();
        const quest = await newQuest(event, 6);
        const players = [];
        for (let n = 0; n < 4; n += 1) {
          players.push(await newPlayer(event));
          await complete(players[n]?.token ?? "", quest);
        }
        const reader = await newPlayer(event);
        const before = await store.read(event, 10, undefined);
        // A pool whose ranking_rows call first removes the reader, as if they left between the two reads.
        const racing = {
          connect: async () => {
            const client = await pool.connect();
            const query = client.query.bind(client) as (...args: unknown[]) => Promise<unknown>;
            (client as unknown as { query: unknown }).query = async (...args: unknown[]) => {
              if (String(args[0]).includes("ranking_rows")) {
                await owner("UPDATE enrollment SET status = 'removed' WHERE id = $1", [
                  reader.enrollment,
                ]);
              }
              return query(...args);
            };
            return client;
          },
        } as unknown as Pool;
        const racy = createRanking({ pool: racing, store, log: () => undefined });
        expect(await racy.read(event, reader.id)).toBe("not_enrolled");
        expect(await store.read(event, 10, undefined)).toEqual(before);
      });

      it("tries a busy rebuild again on the next run", async () => {
        const event = await newEvent();
        await redis.set(`rank:{${event}}:lock`, "someone-else", { PX: 5000 });
        await owner("INSERT INTO ranking_repair (event_id) VALUES ($1) ON CONFLICT DO NOTHING", [
          event,
        ]);
        await repairs.repairDue();
        expect(
          await owner("SELECT 1 FROM ranking_repair WHERE event_id = $1", [event]),
        ).toHaveLength(1);
        await redis.del(`rank:{${event}}:lock`);
        await repairs.repairDue();
        expect(
          await owner("SELECT 1 FROM ranking_repair WHERE event_id = $1", [event]),
        ).toHaveLength(0);
      });

      it("never fails a committed completion because the ranking step failed", async () => {
        const event = await newEvent();
        const a = await newPlayer(event);
        // The completion's statement reads the entry as its owner (migration 0149), so the entry's function itself is
        // broken here, and put back from its own definition afterwards.
        const [kept] = await owner<{ definition: string }>(
          "SELECT pg_get_functiondef('ranking_entry_of(bigint)'::regprocedure) AS definition",
        );
        await owner(
          `CREATE OR REPLACE FUNCTION ranking_entry_of(completion bigint)
             RETURNS TABLE(event_id uuid, enrollment_id uuid, score bigint, score_version bigint, ranked boolean,
                           shown boolean)
             LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
           AS $$ BEGIN RAISE EXCEPTION 'ranking broken for the test'; END $$`,
        );
        try {
          const answer = await complete(a.token, await newQuest(event, 3));
          expect(answer.statusCode).toBe(200);
          expect(answer.json()).toMatchObject({ score: 3, rank: null });
        } finally {
          await owner(kept?.definition ?? "");
        }
        expect(
          await owner("SELECT 1 FROM ranking_repair WHERE event_id = $1", [event]),
        ).toHaveLength(1);
      });

      it("tells no place while the event's ranking is off, and the right one once it is back on", async () => {
        const event = await newEvent();
        const quest = await newQuest(event, 5);
        const [a, b] = [await newPlayer(event), await newPlayer(event)];
        const switchRanking = (on: boolean) =>
          owner("UPDATE event SET config = $2 WHERE id = $1", [
            event,
            { features: { ranking: on } },
          ]);
        expect((await complete(a.token, quest)).json()).toMatchObject({ score: 5, rank: 1 });
        await switchRanking(false);
        expect((await complete(b.token, quest)).json()).toMatchObject({ score: 5, rank: null });
        expect((await complete(b.token, quest)).json()).toMatchObject({ score: 10, rank: null });
        await switchRanking(true);
        // The copy went on all the while: the second player passed the first one, although nobody was told.
        expect((await complete(a.token, quest)).json()).toMatchObject({ score: 10, rank: 2 });
      });

      it("answers the same from PostgreSQL when Redis is down", async () => {
        const event = await newEvent();
        const quest = await newQuest(event, 7);
        const [a, b] = [await newPlayer(event), await newPlayer(event)];
        await complete(a.token, quest);
        await complete(b.token, quest);
        await complete(b.token, quest);
        expect(await view(a.token, event, down)).toEqual(await view(a.token, event));
      });

      it("rebuilds a lost copy from PostgreSQL to the same order (the Done-when)", async () => {
        const event = await newEvent();
        const quest = await newQuest(event, 4);
        const players = [await newPlayer(event), await newPlayer(event), await newPlayer(event)];
        for (const [index, player] of players.entries()) {
          for (let n = 0; n <= index % 2; n += 1) {
            await complete(player.token, quest);
          }
        }
        const before = await view(players[0]?.token ?? "", event);
        await redis.del([`rank:{${event}}`, `rank:{${event}}:member`, `rank:{${event}}:built`]);
        expect(await view(players[0]?.token ?? "", event)).toEqual(before);
        expect(await store.builtAt(event)).toBeDefined();
      });
    });

    /** A live event whose day starts 12 hours from now; multi-day unless `single` (an hour each side of now). */
    const dayEvent = async (single = false): Promise<string> => {
      counter += 1;
      const span = single
        ? "now() - interval '1 hour', now() + interval '1 hour'"
        : "now() - interval '2 days', now() + interval '1 day'";
      const [event] = await owner<{ id: string }>(
        `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at, day_start_hour)
         VALUES ($1, $2, 'Day Fest', 'live', ${span},
                 (extract(hour FROM now() AT TIME ZONE 'Asia/Riyadh')::int + 12) % 24) RETURNING id`,
        [organizer, `TODAY${counter}`],
      );
      return event?.id ?? "";
    };
    const today = (token: string, event: string, scope = "today", app: TestApp = test) =>
      app.app.inject({
        method: "GET",
        url: `/v1/events/${event}/ranking?scope=${scope}`,
        headers: { authorization: `Bearer ${token}` },
      });
    const yesterday = (event: string, enrollment: string, points: number) =>
      owner(
        `INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, actor,
                                   created_at)
         VALUES ($1, $2, $3, 'welcome', $4, $4, 'system', now() - interval '1 day')`,
        [organizer, event, enrollment, points],
      );

    describe("today's ranking (T-216, FR-610, FR-1611)", () => {
      it("shows only today's points, from Redis and from PostgreSQL alike, and leaves the overall order alone", async () => {
        const event = await dayEvent();
        const quest = await newQuest(event, 10);
        const a = await newPlayer(event);
        const b = await newPlayer(event);
        await yesterday(event, a.enrollment, 200);
        await complete(b.token, quest);
        await complete(b.token, quest);
        await complete(a.token, quest);
        const [{ day } = { day: "" }] = await owner<{ day: string }>(
          "SELECT event_day(now(), e)::text AS day FROM event e WHERE e.id = $1",
          [event],
        );
        const copy = `${event}/${day}`;
        // Each completion wrote today's copy too, before anyone read it.
        expect(await redis.hGet(`rank:{${copy}}:member`, b.enrollment)).toMatch(/^v/);
        const seen = await today(a.token, event);
        expect(seen.statusCode).toBe(200);
        const daily = seen.json<View & { today: boolean }>();
        expect(daily.rows.map((row) => row.score)).toEqual([20, 10]);
        expect(daily.me).toMatchObject({ rank: 2, score: 10, nextScore: 20 });
        expect(daily).toMatchObject({ total: 2, today: true });
        expect(await view(a.token, event)).toMatchObject({
          me: { rank: 1, score: 210, nextScore: null },
          today: true,
        });
        expect((await today(a.token, event, "today", down)).json()).toEqual(daily);
        await redis.del([`rank:{${copy}}`, `rank:{${copy}}:member`, `rank:{${copy}}:built`]);
        await owner("SELECT mark_ranking_repair($1)", [event]);
        await repairs.repairDue();
        expect(await store.builtAt(copy)).toBeDefined();
        expect((await today(a.token, event)).json()).toEqual(daily);
      });

      it("says no today's ranking for a single-day event, and refuses a bad scope", async () => {
        const event = await dayEvent(true);
        const a = await newPlayer(event);
        await complete(a.token, await newQuest(event, 3));
        expect(await view(a.token, event)).toMatchObject({ today: false, me: { score: 3 } });
        const off = await today(a.token, event);
        expect([off.statusCode, off.json().code]).toEqual([404, "today_ranking_off"]);
        expect((await today(a.token, event, "week")).statusCode).toBe(400);
        expect((await today(a.token, event, "event")).statusCode).toBe(200);
      });

      it("keeps the overall place when only today's copy cannot be written, and marks the event", async () => {
        const dayless: RankingStore = {
          ...store,
          upsert: (key, entry) =>
            key.includes("/")
              ? Promise.reject(new Error("day copy down"))
              : store.upsert(key, entry),
        };
        const broken = await startApp(db, false, {}, { rankingStore: dayless });
        try {
          const event = await dayEvent();
          const a = await newPlayer(event);
          const answer = await complete(a.token, await newQuest(event, 4), broken);
          expect([answer.statusCode, answer.json().rank]).toEqual([200, 1]);
          expect(
            await owner("SELECT 1 FROM ranking_repair WHERE event_id = $1", [event]),
          ).toHaveLength(1);
        } finally {
          await broken.close();
        }
      });
    });

    const toggle = (
      cookie: string,
      event: string,
      enabled: boolean,
      org = organizer,
      path = "ranking",
    ) =>
      test.app.inject({
        method: "PUT",
        url: `/v1/organizers/${org}/events/${event}/${path}`,
        headers: withSession(cookie),
        payload: { enabled },
      });

    describe("the owner's switch (FR-607)", () => {
      let ownerCookie: string;
      let editorCookie: string;

      beforeAll(async () => {
        const ownerEmail = `owner${counter}@rank.test`;
        const editorEmail = `editor${counter}@rank.test`;
        const ownerId = await createStaff(db.owner, { email: ownerEmail });
        const editorId = await createStaff(db.owner, { email: editorEmail });
        await owner(
          "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'editor')",
          [organizer, ownerId, editorId],
        );
        ownerCookie = await signInFully(test, ownerEmail);
        editorCookie = await signInFully(test, editorEmail);
      });

      it("hides the ranking when the owner turns it off, keeping the event's other switches", async () => {
        const event = await newEvent();
        const a = await newPlayer(event);
        await complete(a.token, await newQuest(event, 2));
        await owner(`UPDATE event SET config = '{"features": {"polls": false}}' WHERE id = $1`, [
          event,
        ]);
        const off = await toggle(ownerCookie, event, false);
        expect(off.statusCode).toBe(200);
        expect(off.json()).toEqual({ ranking: false });
        const [stored] = await owner<{ config: unknown }>(
          "SELECT config FROM event WHERE id = $1",
          [event],
        );
        expect(stored?.config).toEqual({ features: { polls: false, ranking: false } });
        const hidden = await ranking(a.token, event);
        expect(hidden.statusCode).toBe(404);
        expect(hidden.json()).toMatchObject({ code: "ranking_off" });
        const read = await test.app.inject({
          method: "GET",
          url: `/v1/organizers/${organizer}/events/${event}`,
          headers: withSession(ownerCookie),
        });
        expect(read.json()).toMatchObject({ event: { ranking: false } });
        expect((await toggle(ownerCookie, event, true)).statusCode).toBe(200);
        expect((await view(a.token, event)).me).toMatchObject({ rank: 1, score: 2 });
        expect(
          await owner<{ action: string }>(
            "SELECT action FROM audit_log WHERE event_id = $1 AND action = 'event.features.update'",
            [event],
          ),
        ).toHaveLength(2);
      });

      it("hides today's ranking when the owner turns it off (FR-608), leaving the event's ranking", async () => {
        const event = await newEvent();
        const a = await newPlayer(event);
        await complete(a.token, await newQuest(event, 2));
        expect(await view(a.token, event)).toMatchObject({ today: true });
        expect(
          (await toggle(editorCookie, event, false, organizer, "ranking-today")).statusCode,
        ).toBe(403);
        const off = await toggle(ownerCookie, event, false, organizer, "ranking-today");
        expect([off.statusCode, off.json()]).toEqual([200, { rankingToday: false }]);
        expect(await view(a.token, event)).toMatchObject({ today: false, me: { score: 2 } });
        const hidden = await test.app.inject({
          method: "GET",
          url: `/v1/events/${event}/ranking?scope=today`,
          headers: { authorization: `Bearer ${a.token}` },
        });
        expect([hidden.statusCode, hidden.json().code]).toEqual([404, "today_ranking_off"]);
        const read = await test.app.inject({
          method: "GET",
          url: `/v1/organizers/${organizer}/events/${event}`,
          headers: withSession(ownerCookie),
        });
        expect(read.json()).toMatchObject({ event: { ranking: true, rankingToday: false } });
      });

      it("is the owner's: an editor gets 403, another organizer's event 404, a bad body 400", async () => {
        const event = await newEvent();
        expect((await toggle(editorCookie, event, false)).statusCode).toBe(403);
        const [other] = await owner<{ id: string }>(
          `INSERT INTO organizer (name, slug) VALUES ('Other Org', $1) RETURNING id`,
          [`other-${counter}`],
        );
        await addMember(db.owner, other?.id ?? "");
        expect((await toggle(ownerCookie, event, false, other?.id ?? "")).statusCode).toBe(404);
        const [foreign] = await owner<{ id: string }>(
          `INSERT INTO event (organizer_id, join_code, name_en) VALUES ($1, $2, 'Foreign') RETURNING id`,
          [other?.id, `FOREIGN${counter}`],
        );
        expect((await toggle(ownerCookie, foreign?.id ?? "", false)).statusCode).toBe(404);
        const bad = await test.app.inject({
          method: "PUT",
          url: `/v1/organizers/${organizer}/events/${event}/ranking`,
          headers: withSession(ownerCookie),
          payload: { enabled: "no" },
        });
        expect(bad.statusCode).toBe(400);
      });
    });
  },
);
