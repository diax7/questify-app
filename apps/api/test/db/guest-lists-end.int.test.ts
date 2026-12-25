import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { questifyFixture, type QuestifyFixture } from "#test/support/questify";
import { TEST_DATABASE_URL } from "#test/support/test-db";

/**
 * How long a guest list stays (0241, ADR-859): 30 days after its event ended, or the console's number of days, and the
 * tick empties it, the longest ended event first.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("the end of a guest list (database)", () => {
  let f: QuestifyFixture;

  beforeAll(async () => {
    f = await questifyFixture();
  });
  afterAll(async () => {
    await f.close();
  });
  beforeEach(async () => {
    await f.owner("DELETE FROM event_guest");
    await f.owner("DELETE FROM platform_setting WHERE key = 'tuning'");
  });

  let made = 0;
  /** An event that ended that long ago (or has no dates), with a list of so many guests: its id. */
  const listOf = async (endedAgo: string | null, guests = 2, status = "live"): Promise<string> => {
    made += 1;
    const [event] = await f.owner<{ id: string }>(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, $2, 'Past Fest', $3, now() - $4::interval - interval '1 day', now() - $4::interval) RETURNING id`,
      [made % 2 === 0 ? f.ids.orgA : f.ids.orgB, `GST${made}`, status, endedAgo],
    );
    await f.owner(
      `INSERT INTO event_guest (event_id, kind, value, tag)
       SELECT $1, 'email', 'guest' || n || '@list${made}.test', 'VIP' FROM generate_series(1, $2::int) n`,
      [event?.id, guests],
    );
    return event?.id ?? "";
  };
  /** One run of the step, as the server calls it: how many entries went. */
  const purge = async (batch = 10_000): Promise<number> =>
    (await f.run<{ n: number }>({}, "SELECT purge_guest_lists($1) AS n", [batch]))[0]?.n ?? -1;
  const guestsOf = async (event: string): Promise<number> =>
    (
      await f.owner<{ n: number }>(
        "SELECT count(*)::int AS n FROM event_guest WHERE event_id = $1",
        [event],
      )
    )[0]?.n ?? -1;

  it("empties a list 30 days after the event ended, for every organizer and whatever became of the event", async () => {
    const over = [
      await listOf("30 days 1 minute"),
      await listOf("400 days", 3, "archived"),
      await listOf("31 days", 1, "draft"),
    ];
    const kept = [
      await listOf("29 days 23 hours"),
      await listOf("-1 day"),
      await listOf(null, 2, "draft"),
    ];
    expect(await purge()).toBe(6);
    expect(await Promise.all(over.map(guestsOf))).toEqual([0, 0, 0]);
    expect(await Promise.all(kept.map(guestsOf))).toEqual([2, 2, 2]);
    expect(await purge()).toBe(0);
  });

  it("takes the event that ended first, at most a batch in one run", async () => {
    const [later, first] = [await listOf("40 days", 3), await listOf("50 days", 3)];
    expect(await purge(2)).toBe(2);
    expect([await guestsOf(first), await guestsOf(later)]).toEqual([1, 3]);
    expect(await purge(2)).toBe(2);
    expect([await guestsOf(first), await guestsOf(later)]).toEqual([0, 2]);
    // A batch of nothing still works, one entry at a time, so the step can never stand still.
    expect(await purge(0)).toBe(1);
  });

  it("follows the number of days set in the console", async () => {
    const event = await listOf("10 days");
    expect(await purge()).toBe(0);
    await f.owner(
      `INSERT INTO platform_setting (key, value) VALUES ('tuning', '{"guestListDays": 9}')`,
    );
    expect(await purge()).toBe(2);
    expect(await guestsOf(event)).toBe(0);
  });
});
