import { copyFile, cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MIGRATIONS, templateName } from "#test/support/template-db";
import {
  TEST_DATABASE_URL,
  createTestDatabase,
  reopenTestDatabase,
  type TestDatabase,
} from "#test/support/test-db";

const DAY = "2026-12-24";

describe("the name of the template", () => {
  let folder: string;
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), "migrations-"));
    await copyFile(join(MIGRATIONS, "0001_baseline.sql"), join(folder, "0001_baseline.sql"));
  });
  afterAll(() => rm(folder, { recursive: true }));

  it("changes with any file, a new file and the day, and with nothing else", async () => {
    const name = await templateName(folder, DAY);
    expect(name).toMatch(/^questify_template_[0-9a-f]{16}$/);
    await writeFile(join(folder, "notes.md"), "not a migration");
    expect(await templateName(folder, DAY)).toBe(name);
    expect(await templateName(folder, "2026-12-25")).not.toBe(name);

    await writeFile(join(folder, "0002_more.sql"), "SELECT 1;");
    const more = await templateName(folder, DAY);
    await writeFile(join(folder, "0002_more.sql"), "SELECT 2;");
    expect(new Set([name, more, await templateName(folder, DAY)]).size).toBe(3);
  });
});

/** What belongs to the database itself, and so is not in a copy unless it is copied by name. */
const OF_THE_DATABASE = `
  SELECT (SELECT array_agg(coalesce(nullif(a.grantee, 0)::regrole::text, 'PUBLIC') || ' ' || a.privilege_type ORDER BY 1)
          FROM aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a) AS rights,
         (SELECT count(*)::int FROM pg_db_role_setting s WHERE s.setdatabase = d.oid) AS settings
  FROM pg_database d WHERE d.datname = current_database()`;

const read = async (db: TestDatabase, sql: string) => (await db.owner.query(sql)).rows;

describe.skipIf(TEST_DATABASE_URL === undefined)("a copied test database", () => {
  let copied: TestDatabase;
  let migrated: TestDatabase;
  let folder: string;
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), "migrations-"));
    await cp(MIGRATIONS, folder, { recursive: true });
    [copied, migrated] = await Promise.all([createTestDatabase(), createTestDatabase(folder)]);
  });
  afterAll(async () => {
    await Promise.all([copied.close(), migrated.close(), rm(folder, { recursive: true })]);
  });

  it("is what running every migration makes, with the same rights on the database itself", async () => {
    for (const sql of [
      OF_THE_DATABASE,
      "SELECT version, checksum FROM schema_migration ORDER BY 1",
    ]) {
      const expected = await read(migrated, sql);
      expect(expected.length).toBeGreaterThan(0);
      expect(await read(copied, sql)).toEqual(expected);
    }
  });
});

describe.skipIf(TEST_DATABASE_URL === undefined)("a test database opened again by its name", () => {
  it("goes on with its rows, runs what came since, and is still there after closing", async () => {
    const first = await createTestDatabase();
    try {
      await first.owner.query("INSERT INTO organizer (name, slug) VALUES ('Kept', 'kept')");
      const files = "SELECT count(*)::int AS n FROM schema_migration";
      const all = await read(first, files);
      // As if the newest file had come after the first start: it is one that can run twice.
      const newest = "0218_switched_off_types.sql";
      await first.owner.query("DELETE FROM schema_migration WHERE version = $1", [newest]);

      const again = await reopenTestDatabase(new URL(first.appUrl).pathname.slice(1));
      expect(await read(again, files)).toEqual(all);
      await again.close();
      expect(await read(first, "SELECT name FROM organizer")).toEqual([{ name: "Kept" }]);
    } finally {
      await first.close();
    }
  });

  it("refuses the name of any other database", async () => {
    await expect(reopenTestDatabase("postgres")).rejects.toThrow("Not a test database");
  });
});
