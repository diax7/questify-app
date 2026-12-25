import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

/**
 * PostgreSQL 17.12 refuses to add a column with a default to a table while a function with a standard body (RETURN,
 * BEGIN ATOMIC) takes the table's row (ADR-861). Such a function would stop a later migration, on a new database and on
 * a live one.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("functions that take a table's row", () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });

  afterAll(async () => {
    await db.close();
  });

  it("have a text body, never a standard one", async () => {
    const { rows } = await db.owner.query<{ name: string }>(
      `SELECT p.oid::regprocedure::text AS name
       FROM pg_proc p
       WHERE p.pronamespace = 'public'::regnamespace AND p.prosqlbody IS NOT NULL
         AND EXISTS (SELECT 1 FROM unnest(p.proargtypes || p.prorettype) used (type)
                     JOIN pg_type t ON t.oid = used.type JOIN pg_class c ON c.oid = t.typrelid
                     WHERE c.relkind = 'r')`,
    );
    expect(rows).toEqual([]);
  });

  it("let every table take a new column with a default", async () => {
    const { rows: tables } = await db.owner.query<{ name: string }>(
      `SELECT c.oid::regclass::text AS name FROM pg_class c
       WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' ORDER BY 1`,
    );
    expect(tables.length).toBeGreaterThan(100);
    const refused: string[] = [];
    await db.owner.query("BEGIN");
    for (const { name } of tables) {
      await db.owner.query("SAVEPOINT one");
      await db.owner
        .query(`ALTER TABLE ${name} ADD COLUMN probe boolean NOT NULL DEFAULT true`)
        .catch((error: Error) => refused.push(`${name}: ${error.message}`));
      await db.owner.query("ROLLBACK TO SAVEPOINT one");
    }
    await db.owner.query("ROLLBACK");
    expect(refused).toEqual([]);
  });
});
