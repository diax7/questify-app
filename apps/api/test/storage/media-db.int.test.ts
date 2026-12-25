import { Pool } from "pg";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { withRequestContext } from "#src/db/context";
import { reconcileMedia } from "#src/storage/reconcile";
import { startMediaWorker } from "#src/storage/worker";
import { startMediaFixture, type MediaFixture } from "#test/storage/media-test-store";
import {
  TEST_DATABASE_URL,
  addMember,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

/**
 * Both databases together (T-814, ADR-839): a deleted `media_object` row leaves no byte row after one worker run, a put
 * that lands after its slot was swept is deleted again, and the daily reconcile deletes old byte rows nothing names,
 * keeps named and young ones, and stops at its cap.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("the main and media databases together", () => {
  let db: TestDatabase;
  let pool: Pool;
  let media: MediaFixture;
  let tenants: Awaited<ReturnType<typeof seedTwoTenants>>;
  let staff: string;
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    pool = new Pool({ connectionString: db.appUrl, max: 3 });
    media = await startMediaFixture();
    tenants = await seedTwoTenants(db.owner);
    staff = await addMember(db.owner, tenants.orgA);
  });
  afterAll(async () => {
    await pool.end();
    await media.close();
    await db.close();
  });
  beforeEach(async () => {
    await db.owner.query("DELETE FROM media_object");
    await db.owner.query("DELETE FROM media_delete");
    await media.media.owner.query("DELETE FROM media_blob");
  });

  /** `n` photo rows of player A in `event` (event A by default), their bytes in the media database. */
  const named = async (n: number, event = tenants.eventA): Promise<string[]> => {
    counter += 1;
    const { rows } = await db.owner.query<{ id: string; key: string }>(
      `INSERT INTO media_object (id, organizer_id, event_id, purpose, key, uploaded_by_player, request_key)
       SELECT id, $1::uuid, $2::uuid, 'submission', 'o/' || $1::uuid::text || '/e/' || $2::uuid::text || '/submission/' || id || '.jpg', $3::uuid,
              'k' || $4 || '-' || s.n
       FROM (SELECT gen_random_uuid() AS id, g AS n FROM generate_series(1, $5) g) s
       RETURNING id, key`,
      [tenants.orgA, event, tenants.playerA, counter, n],
    );
    for (const row of rows) await media.store.put(row.key, Buffer.from(row.id));
    return rows.map((row) => row.key);
  };
  /** A banner of `event` (event A by default) with its two copies: its row and its keys, the bytes in the media database. */
  const banner = async (event = tenants.eventA): Promise<{ id: string; keys: string[] }> => {
    const id = crypto.randomUUID();
    const keys = ["banner", "bannermedium", "bannersmall"].map(
      (kind) => `o/${tenants.orgA}/e/${event}/${kind}/${id}.jpg`,
    );
    await db.owner.query(
      `INSERT INTO media_object (id, organizer_id, event_id, purpose, format, key, uploaded_by_staff, request_key)
       VALUES ($1, $2, $3, 'banner', 'jpeg', $4, $5, $1::uuid::text)`,
      [id, tenants.orgA, event, keys[0], staff],
    );
    for (const key of keys) await media.store.put(key, Buffer.from(key));
    return { id, keys };
  };
  const orphan = async (): Promise<string> => {
    const key = `o/${tenants.orgB}/e/${tenants.eventB}/submission/${crypto.randomUUID()}.jpg`;
    await media.store.put(key, Buffer.from(key));
    return key;
  };
  const ageAll = (except: readonly string[] = []) =>
    media.media.owner.query(
      "UPDATE media_blob SET created_at = now() - interval '2 hours' WHERE NOT (key = ANY ($1))",
      [except],
    );
  const runWorker = async (lines: Record<string, unknown>[] = []) => {
    const worker = startMediaWorker({
      pool,
      store: media.store,
      intervalMs: 3_600_000,
      log: (_level, fields) => lines.push(fields),
    });
    const totals = await worker.runOnce();
    await worker.stop();
    return totals;
  };

  it("deletes the bytes of every row an event's deletion takes (the cascade an erasure, wipe or purge ends in)", async () => {
    const { rows } = await db.owner.query<{ id: string }>(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, 'GONE1', 'Gone', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
      [tenants.orgA],
    );
    const event = rows[0]?.id ?? "";
    const kept = await named(1);
    await named(3, event);
    // A banner's copies stand in no row of the main database: they go with the banner.
    await banner(event);
    expect(await media.keys()).toHaveLength(7);
    await db.owner.query("DELETE FROM event WHERE id = $1", [event]);
    expect((await runWorker()).deleted).toBe(4);
    expect(await media.keys()).toEqual(kept);
  });

  it("deletes again the bytes of a put that landed after its slot was swept", async () => {
    const [key] = await named(1);
    const { rows } = await db.owner.query<{ id: string }>(
      "SELECT id FROM media_object WHERE key = $1",
      [key],
    );
    const id = rows[0]?.id ?? "";
    await media.store.deleteMany([String(key)]);
    // The sweep takes the slot (its key is queued), and the worker finds nothing to delete yet.
    await db.owner.query("DELETE FROM media_object WHERE id = $1", [id]);
    await runWorker();
    // Then the slow upload lands: its bytes are written and media_stored queues the key again.
    await media.store.put(String(key), Buffer.from("late"));
    const stored = await withRequestContext(db.app, { playerId: tenants.playerA }, () =>
      db.app.query<{ ok: boolean }>("SELECT media_stored($1, $2, 4, 1, 1) AS ok", [id, key]),
    );
    expect(stored.rows[0]?.ok).toBe(false);
    expect((await runWorker()).deleted).toBe(1);
    expect(await media.keys()).toEqual([]);
  });

  it("keeps a picture's copies while the picture is named, and deletes them all when it is not", async () => {
    const [gone, kept] = [await banner(), await banner()];
    for (const kind of ["bannermedium", "picturesmall"]) {
      const lost = `o/${tenants.orgB}/e/${tenants.eventB}/${kind}/${crypto.randomUUID()}.jpg`;
      await media.store.put(lost, Buffer.from("lost"));
    }
    await ageAll();
    expect(await reconcileMedia({ pool, store: media.store })).toEqual({
      outcome: "done",
      scanned: 8,
      unknown: 2,
      deleted: 2,
    });
    await db.owner.query("DELETE FROM media_object WHERE id = $1", [gone.id]);
    expect((await runWorker()).deleted).toBe(1);
    expect(await media.keys()).toEqual(kept.keys);
  });

  it("gives a banner from before its copies on the daily run, counts what is no picture, and they go with it", async () => {
    const [old, whole] = [await banner(), await banner()];
    const photos = await named(2);
    const key = String(old.keys[0]);
    await media.media.owner.query("DELETE FROM media_blob WHERE key = ANY ($1)", [old.keys]);
    const wide = sharp({ create: { width: 1400, height: 300, channels: 3, background: "#2a6" } });
    await media.store.put(key, await wide.jpeg().toBuffer());
    await ageAll();
    await db.owner.query("UPDATE media_reconcile_run SET started_at = now() - interval '1 day'");
    const lines: Record<string, unknown>[] = [];
    await runWorker(lines);
    expect(lines).toEqual([
      { event: "media.reconcile", scanned: 6, unknown: 0, deleted: 0 },
      // The two photos' bytes are no picture here: they stay, without a copy.
      { event: "media.copies", made: 1, unreadable: 2, left: false },
    ]);
    const widths = old.keys.map(
      async (copy) => (await sharp((await media.row(copy))?.body).metadata()).width,
    );
    expect(await Promise.all(widths)).toEqual([1400, 1080, 400]);
    expect(await media.keys()).toEqual([...old.keys, ...whole.keys, ...photos].toSorted());
    await db.owner.query("DELETE FROM media_object WHERE id = $1", [old.id]);
    expect((await runWorker()).deleted).toBe(1);
    expect(await media.keys()).toEqual([...whole.keys, ...photos].toSorted());
  });

  it("deletes old byte rows nothing names, keeps named and young ones, and stops at its cap", async () => {
    const keys = await named(20);
    const lost = await orphan();
    const young = await orphan();
    await ageAll([young]);
    expect(await reconcileMedia({ pool, store: media.store })).toEqual({
      outcome: "done",
      scanned: 21,
      unknown: 1,
      deleted: 1,
    });
    expect(await media.keys()).toEqual([...keys, young].toSorted());
    expect(lost).not.toBe(young);

    // A stale main restore: rows the main database no longer names, more than the cap (its floor of 10) allows.
    await db.owner.query("DELETE FROM media_object WHERE key = ANY ($1)", [keys.slice(0, 11)]);
    await db.owner.query("DELETE FROM media_delete");
    await ageAll();
    expect(await reconcileMedia({ pool, store: media.store })).toEqual({
      outcome: "blocked",
      scanned: 21,
      unknown: 12,
      deleted: 0,
    });
    expect(await media.keys()).toHaveLength(21);
    expect(await reconcileMedia({ pool, store: media.store }, { all: true })).toMatchObject({
      outcome: "done",
      deleted: 12,
    });
    expect(await media.keys()).toEqual(keys.slice(11).toSorted());
  });
});
