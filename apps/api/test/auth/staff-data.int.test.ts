import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStaffAccount, setPlatformAdmin } from "#src/auth/staff-admin";
import { eraseStaff, staffData } from "#src/privacy/staff";
import {
  TEST_DATABASE_URL,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

/** A staff member asks for their data, or to be deleted (Q-445). */
const NOTE = { reason: "Asked by email, case 14", by: "coordinator" };
const mail = {
  email: { name: "test", send: () => Promise.resolve() },
  dashboardOrigin: "https://example.test",
};

/** Every table in which any column of any row holds the text. */
async function tablesHolding(owner: Client, text: string): Promise<string[]> {
  const { rows } = await owner.query<{ name: string }>(
    `SELECT c.oid::regclass::text AS name FROM pg_class c
     WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' ORDER BY 1`,
  );
  const found: string[] = [];
  for (const { name } of rows) {
    const hit = await owner.query(`SELECT 1 FROM ${name} t WHERE t::text ILIKE $1 LIMIT 1`, [
      `%${text}%`,
    ]);
    if (hit.rowCount !== 0) found.push(name);
  }
  return found;
}

describe.skipIf(TEST_DATABASE_URL === undefined)("a staff member's data", () => {
  let db: TestDatabase;
  let orgA: string;
  let orgB: string;

  const account = async (email: string) => (await createStaffAccount(db.owner, { email }, mail)).id;
  const join = (organizer: string, staff: string, role: "owner" | "editor") =>
    db.owner.query(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, $3)",
      [organizer, staff, role],
    );

  /** Someone with a row in every table that can hold a staff member. */
  async function busy(email: string): Promise<string> {
    const id = await account(email);
    await join(orgA, id, "editor");
    await db.owner.query(
      `INSERT INTO staff_session (staff_user_id, token_hash, user_agent, ip)
       VALUES ($1, sha256($2::bytea), 'Test browser', '203.0.113.9')`,
      [id, email],
    );
    await db.owner.query(
      `INSERT INTO organizer_invite (organizer_id, email, role, token_hash, invited_by, expires_at)
       SELECT $1, $2::text, 'editor', sha256(convert_to($2::text, 'UTF8')), staff_user_id, now() + interval '7 days'
       FROM organizer_member WHERE organizer_id = $1 AND role = 'owner' LIMIT 1`,
      [orgB, email],
    );
    await db.owner.query(
      `INSERT INTO audit_log (actor_type, actor_id, organizer_id, action, target_type, target_id)
       VALUES ('staff', $1, $2, 'event.update', 'event', 'x')`,
      [id, orgA],
    );
    return id;
  }

  beforeAll(async () => {
    db = await createTestDatabase();
    ({ orgA, orgB } = await seedTwoTenants(db.owner));
    await join(orgA, await account("owner.a@example.com"), "owner");
    await join(orgB, await account("owner.b@example.com"), "owner");
  });

  afterAll(async () => {
    await db.close();
  });

  it("reads out all of it, and neither a hash nor another person", async () => {
    await busy("huda@example.com");
    const data = await staffData(db.owner, " Huda@Example.com ");
    expect(data.account).toMatchObject([{ email: "huda@example.com", status: "active" }]);
    expect(data.teams).toMatchObject([{ organizer: "Najd Events", role: "editor", events: null }]);
    expect(data.invitesToThem).toMatchObject([{ organizer: "Tabuk Fest", role: "editor" }]);
    expect(data.sessions).toMatchObject([{ ip: "203.0.113.9", user_agent: "Test browser" }]);
    expect(data.actions).toMatchObject([{ action: "event.update", organizer: "Najd Events" }]);
    const text = JSON.stringify(data);
    expect(text).not.toMatch(/hash|argon2|owner\.[ab]@/);
    await expect(staffData(db.owner, "nobody@example.com")).rejects.toThrow(
      "No staff account has the email nobody@example.com.",
    );
  });

  it("erases the person everywhere and keeps the history without them", async () => {
    const id = await busy("salem@example.com");
    expect((await tablesHolding(db.owner, "salem@example.com")).length).toBeGreaterThan(1);
    expect(await eraseStaff(db.owner, "salem@example.com", NOTE)).toEqual({ id });

    expect(await tablesHolding(db.owner, "salem@example.com")).toEqual([]);
    const { rows } = await db.owner.query(
      "SELECT email, platform_role, status FROM staff_user WHERE id = $1",
      [id],
    );
    expect(rows).toEqual([
      {
        email: `deleted-${id.slice(0, 8)}@deleted.invalid`,
        platform_role: "none",
        status: "disabled",
      },
    ]);
    const history = await db.owner.query<{ action: string; after: unknown }>(
      "SELECT action, after FROM audit_log WHERE actor_id = $1 OR target_id = $1::text ORDER BY id",
      [id],
    );
    expect(history.rows.map((row) => row.action)).toEqual([
      "staff.create",
      "staff.invite",
      "event.update",
      "staff.erase",
    ]);
    expect(history.rows.at(-1)?.after).toEqual(NOTE);
    // The address is free again: nothing remembers it.
    expect(await account("salem@example.com")).not.toBe(id);
  });

  it("refuses to leave an organizer without its owner, or Questify without an admin", async () => {
    await expect(eraseStaff(db.owner, "owner.a@example.com", NOTE)).rejects.toThrow(
      "owner.a@example.com owns Najd Events; transfer the ownership first (Team).",
    );
    await account("root@example.com");
    await setPlatformAdmin(db.owner, "root@example.com", true, NOTE);
    await expect(eraseStaff(db.owner, "root@example.com", NOTE)).rejects.toThrow(
      /last active platform admin/,
    );
    await expect(
      eraseStaff(db.owner, "owner.a@example.com", { reason: "no", by: "x" }),
    ).rejects.toThrow(/reason of 10 to 300 characters/);
    expect((await staffData(db.owner, "owner.a@example.com")).teams).toHaveLength(1);
  });
});
