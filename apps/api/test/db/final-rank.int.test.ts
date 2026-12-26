import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRanking, type RankingView } from "#src/ranking/ranking";
import type { RankingStore } from "#src/ranking/store";
import { TEST_DATABASE_URL } from "#test/support/test-db";
import { questifyFixture, type QuestifyFixture } from "#test/support/questify";

const board = (seen: RankingView) => seen.rows.map((row) => [row.rank, row.username, row.score]);
const mine = ({ me, total }: RankingView) => [me?.rank, me?.score, me?.nextScore, total];

/**
 * The final-rank snapshot (T-403, migration 0065, ADR-275): written once with result_place at confirmation, from one
 * ordering; append-only; the backfill for events confirmed before it; kept on erasure tombstones.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("final ranks (database)", () => {
  let f: QuestifyFixture;
  beforeAll(async () => {
    f = await questifyFixture();
  });
  afterAll(async () => {
    await f.close();
  });

  const ranksOf = (event: string) =>
    f.owner<{ rank: number; enrollment_id: string }>(
      "SELECT rank, enrollment_id FROM final_rank WHERE event_id = $1 ORDER BY rank",
      [event],
    );
  const placesOf = (event: string) =>
    f.owner<{ rank: number; enrollment_id: string }>(
      "SELECT rank, enrollment_id FROM result_place WHERE event_id = $1 ORDER BY rank",
      [event],
    );
  /** `count` ranked members with distinct scores (highest first), plus a zero-point member and an operator. */
  const crowd = async (count: number) => {
    const event = await f.newEvent();
    const ranked: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const enrollment = await f.join(event, await f.newPlayer());
      await f.earn(event, enrollment, { points: 1000 - i });
      ranked.push(enrollment);
    }
    const zero = await f.join(event, await f.newPlayer());
    const operator = await f.newPlayer();
    const staffed = await f.join(event, operator);
    await f.earn(event, staffed, { points: 5000 });
    await f.owner(
      "INSERT INTO staff_assignment (organizer_id, event_id, player_id, abilities) VALUES ($1, $2, $3, $4)",
      [f.ids.orgA, event, operator, ["hand_over"]],
    );
    return { event, ranked, zero, staffed };
  };

  it("writes every ranked member once at confirmation; its top equals result_place", async () => {
    const { event, ranked, zero, staffed } = await crowd(12);
    expect(await f.confirm(event)).toBe("confirmed");
    const ranks = await ranksOf(event);
    expect(ranks.map((row) => row.enrollment_id)).toEqual(ranked);
    expect(ranks.map((row) => row.rank)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(await placesOf(event)).toEqual(ranks.slice(0, 10));
    expect(ranks.map((row) => row.enrollment_id)).not.toContain(zero);
    expect(ranks.map((row) => row.enrollment_id)).not.toContain(staffed);
    expect(await f.confirm(event)).toBe("replayed");
    expect(await ranksOf(event)).toHaveLength(12);
  });

  it("is append-only for every role, the owner included", async () => {
    const { event } = await crowd(2);
    await f.confirm(event);
    for (const sql of [
      "UPDATE final_rank SET rank = rank + 10 WHERE event_id = $1",
      "DELETE FROM final_rank WHERE event_id = $1",
    ]) {
      await expect(f.owner(sql, [event])).rejects.toThrow(/never be changed/);
    }
    await expect(f.owner("TRUNCATE final_rank")).rejects.toThrow(/never be changed/);
    expect(await ranksOf(event)).toHaveLength(2);
  });

  it("backfills an event confirmed before the snapshot: its places first, then the rest; once", async () => {
    const { event, ranked } = await crowd(12);
    await f.owner(
      "INSERT INTO event_result (event_id, organizer_id, confirmed_at) VALUES ($1, $2, now())",
      [event, f.ids.orgA],
    );
    // An older confirmation froze the top ten in a different order from today's scores.
    const frozen = [ranked[1], ranked[0], ...ranked.slice(2, 10)];
    for (const [i, enrollment] of frozen.entries()) {
      await f.owner(
        "INSERT INTO result_place (event_id, rank, enrollment_id, score, score_version) VALUES ($1, $2, $3, 1, 1)",
        [event, i + 1, enrollment],
      );
    }
    const before = await f.owner<{ n: string }>("SELECT count(*) AS n FROM final_rank");
    await f.owner("SELECT backfill_final_ranks()");
    expect((await ranksOf(event)).map((row) => row.enrollment_id)).toEqual([
      ...frozen,
      ranked[10],
      ranked[11],
    ]);
    const once = await f.owner<{ n: string }>("SELECT count(*) AS n FROM final_rank");
    expect(Number(once[0]?.n) - Number(before[0]?.n)).toBe(12);
    await f.owner("SELECT backfill_final_ranks()");
    expect(await f.owner<{ n: string }>("SELECT count(*) AS n FROM final_rank")).toEqual(once);
  });

  /** An event that is over with so many players, 100 points for the last, 10 more for each before. */
  const over = async (count: number) => {
    const event = await f.newEvent();
    const players: { id: string; enrollment: string; name: string; score: number }[] = [];
    for (let n = count; n > 0; n -= 1) {
      const id = await f.newPlayer();
      const enrollment = await f.join(event, id);
      const score = 90 + 10 * n;
      await f.earn(event, enrollment, { points: score });
      players.push({ id, enrollment, name: await f.usernameOf(id), score });
    }
    return { event, players };
  };
  /** The ranking as the player reads it; `store` is Redis' copy, none unless given. */
  const read = async (event: string, player: string | undefined, store?: RankingStore) => {
    const logs: unknown[] = [];
    const ranking = createRanking({ pool: f.pool, store, log: (...line) => logs.push(line) });
    const seen = await ranking.read(event, player ?? "");
    expect(logs).toEqual([]);
    if (typeof seen === "string") throw new Error(seen);
    return seen;
  };
  /** A copy that must not be asked: every call of it is an error. */
  const silent = new Proxy({} as RankingStore, {
    get: (_, call) => () => Promise.reject(new Error(`asked the copy: ${String(call)}`)),
  });

  describe("the ranking after the results (FR-606)", () => {
    it("answers with the kept places, whoever leaves, is banned or deletes the account afterwards", async () => {
      const { event, players } = await over(12);
      const last = players[11];
      const before = await read(event, last?.id);
      expect(mine(before)).toEqual([12, 100, 110, 12]);
      expect(await f.confirm(event)).toBe("confirmed");
      expect(await read(event, last?.id, silent)).toEqual(before);
      await f.owner("UPDATE enrollment SET status = 'left' WHERE id = $1", [
        players[1]?.enrollment,
      ]);
      await f.owner("UPDATE enrollment SET status = 'banned' WHERE id = $1", [
        players[2]?.enrollment,
      ]);
      await f.asPlayer(players[3]?.id ?? "", "SELECT * FROM erase_player($1, true, $2)", [
        await f.deletionToken(players[3]?.id ?? ""),
        randomUUID(),
      ]);
      const after = await read(event, last?.id, silent);
      expect(mine(after)).toEqual([12, 100, 110, 12]);
      expect(board(after)).toEqual(
        players.slice(0, 10).map(({ name, score }, n) => [n + 1, n === 3 ? null : name, score]),
      );
      // Of a deleted account the place stays, and nothing of the player.
      expect(after.rows[3]).toMatchObject({ hidden: true, avatar: null, equipment: null });
      expect(after.rows.filter((row) => row.hidden)).toHaveLength(1);
      expect(mine(await read(event, players[0]?.id, silent))).toEqual([1, 210, null, 12]);
    });

    it("keeps the points as they stood at the results, though some are given back later", async () => {
      const { event, players } = await over(12);
      await f.confirm(event);
      for (const back of [players[4], players[10], players[11]]) {
        await f.earn(event, back?.enrollment ?? "", { points: 500 });
      }
      const seen = await read(event, players[11]?.id, silent);
      expect(mine(seen)).toEqual([12, 100, 110, 12]);
      expect(board(seen)).toEqual(
        players.slice(0, 10).map(({ name, score }, n) => [n + 1, name, score]),
      );
    });

    it("follows who is there until the results are confirmed, and gives no place without points", async () => {
      const { event, players } = await over(3);
      await f.owner("UPDATE enrollment SET status = 'left' WHERE id = $1", [
        players[0]?.enrollment,
      ]);
      expect(mine(await read(event, players[2]?.id))).toEqual([2, 100, 110, 2]);
      const idle = await f.newPlayer();
      await f.join(event, idle);
      await f.confirm(event);
      // The one who had left before stands in no place, also when they come back.
      await f.owner("UPDATE enrollment SET status = 'active' WHERE id = $1", [
        players[0]?.enrollment,
      ]);
      expect(mine(await read(event, players[0]?.id, silent))).toEqual([
        undefined,
        undefined,
        undefined,
        2,
      ]);
      expect(await read(event, idle, silent)).toMatchObject({ me: null, total: 2 });
    });

    it("hides a player the reader blocked, and answers no one who does not play the event", async () => {
      const { event, players } = await over(2);
      await f.confirm(event);
      await f.owner("INSERT INTO player_block (blocker_id, blocked_id) VALUES ($1, $2)", [
        players[1]?.id,
        players[0]?.id,
      ]);
      const seen = await read(event, players[1]?.id, silent);
      expect(seen.rows[0]).toMatchObject({ rank: 1, username: null, hidden: true, score: 110 });
      const kept = (player: string) =>
        f.asPlayer(player, "SELECT place FROM ranking_kept($1, 10)", [event]);
      expect(await kept(players[1]?.id ?? "")).toHaveLength(2);
      expect(await kept(await f.newPlayer())).toEqual([]);
      await expect(
        f.db.outsider.query("SELECT * FROM public.ranking_kept($1, 10)", [event]),
      ).rejects.toThrow(/permission denied/);
    });
  });

  it("keeps the rank and the earned tier on an erased player's tombstone", async () => {
    const event = await f.newEvent();
    const player = await f.newPlayer();
    const enrollment = await f.join(event, player);
    await f.earn(event, enrollment);
    await f.confirm(event);
    await f.reveal(event);
    expect(await f.sync(player)).toEqual([
      { id: "events-attended", tier: "bronze", xp: 50 },
      { id: "top-ten", tier: "bronze", xp: 50 },
    ]);
    await f.asPlayer(player, "SELECT * FROM erase_player($1, true, $2)", [
      await f.deletionToken(player),
      randomUUID(),
    ]);
    expect(await ranksOf(event)).toEqual([{ rank: 1, enrollment_id: enrollment }]);
    expect(await f.earned(player)).toEqual(["events-attended:bronze", "top-ten:bronze"]);
  });

  it.runIf(process.env["QUESTIFY_TIMING"] === "1")(
    "confirms 20,000 ranked members within 10 seconds (opt-in timing)",
    async () => {
      const event = await f.newEvent();
      await f.owner(
        "INSERT INTO player (username) SELECT 'rank_load_' || i FROM generate_series(1, 20000) i",
      );
      await f.owner(
        `INSERT INTO enrollment (organizer_id, event_id, player_id, score, score_version)
         SELECT $1, $2, p.id, 100000 - row_number() OVER (ORDER BY p.username), row_number() OVER (ORDER BY p.username)
         FROM player p WHERE p.username LIKE 'rank_load_%'`,
        [f.ids.orgA, event],
      );
      const started = Date.now();
      expect(await f.confirm(event)).toBe("confirmed");
      const elapsed = Date.now() - started;
      expect(await ranksOf(event)).toHaveLength(20000);
      expect(elapsed, `confirm_results with 20,000 ranked members took ${elapsed} ms`).toBeLessThan(
        10_000,
      );
    },
    120_000,
  );
});
