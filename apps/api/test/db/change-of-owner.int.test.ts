import { randomBytes } from "node:crypto";
import { cp, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { withRequestContext } from "#src/db/context";
import { withPreIdentityContext } from "#src/db/pre-identity";
import {
  TEST_DATABASE_URL,
  addMember,
  addStaffSession,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";
import { blocked } from "#test/support/souvenirs";

const MIGRATIONS = join(import.meta.dirname, "../../migrations");
const FILE = "0242_owner_changes.sql";
const WEEK = 7 * 24 * 60 * 60;

/**
 * Who owns an organizer, decided in the database (ADR-859, migration 0242): the next owner's invite, the handover and a
 * former owner's removal go through functions that ask for the caller's own live session and how fresh it is.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("a change of owner (database)", () => {
  let db: TestDatabase;
  let second: Client;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let org: string;
  let boss: string;
  let editor: string;
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    ids = await seedTwoTenants(db.owner);
    second = new Client({ connectionString: db.appUrl });
    await second.connect();
  });
  afterAll(async () => {
    await second.end();
    await db.close();
  });

  const rows = async <T extends Record<string, unknown>>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;

  /** Every test has its own organizer with one owner and one editor. */
  beforeEach(async () => {
    counter += 1;
    const [made] = await rows<{ id: string }>(
      "INSERT INTO organizer (name, slug) VALUES ('Handing Co', $1) RETURNING id",
      [`handing-${counter}`],
    );
    org = made?.id ?? "";
    boss = await addMember(db.owner, org, "owner");
    editor = await addMember(db.owner, org, "editor");
  });

  const session = (who: string, minutesAgo = 0) => addStaffSession(db.owner, who, minutesAgo);
  const emailOf = async (who: string) =>
    (await rows<{ email: string }>("SELECT email FROM staff_user WHERE id = $1", [who]))[0]
      ?.email ?? "";
  const roles = async () =>
    Object.fromEntries(
      (
        await rows<{ id: string; role: string }>(
          "SELECT staff_user_id AS id, role FROM organizer_member WHERE organizer_id = $1",
          [org],
        )
      ).map((row) => [row.id, row.role]),
    );
  const history = async () =>
    (
      await rows<{ action: string }>(
        "SELECT action FROM audit_log WHERE organizer_id = $1 ORDER BY id",
        [org],
      )
    ).map((row) => row.action);

  const as = async <T extends Record<string, unknown>>(
    who: string,
    sql: string,
    values: unknown[],
    seat = org,
    client = db.app,
  ) =>
    withRequestContext(
      client,
      { organizerId: seat, staffUserId: who },
      async () => (await client.query<T>(sql, values)).rows,
    );
  const inviteOwner = (
    who: string,
    mine: Buffer,
    address: string,
    token = randomBytes(32),
    where = org,
  ) =>
    as<{ outcome: string; invite_id: string | null }>(
      who,
      "SELECT * FROM owner_invite($1, $2, $3, $4, $5, NULL)",
      [mine, where, address, token, WEEK],
    );
  const remove = (who: string, mine: Buffer, member: string, where = org, client = db.app) =>
    as<{ outcome: string; org_name: string; former_owner: string | null }>(
      who,
      "SELECT * FROM remove_member($1, $2, $3, NULL)",
      [mine, where, member],
      org,
      client,
    );
  const accept = (who: string, mine: Buffer, token: Buffer, client = db.app) =>
    withPreIdentityContext(
      client,
      { kind: "invite", tokenHash: token.toString("hex") },
      async ({ promote }) => {
        await promote(who);
        return (await client.query("SELECT * FROM accept_invite($1, NULL)", [mine])).rows;
      },
    );
  /** An owner invite to this member, ready to be accepted. */
  const invited = async (who: string): Promise<Buffer> => {
    const token = randomBytes(32);
    await inviteOwner(boss, await session(boss), await emailOf(who), token);
    return token;
  };
  const handOver = async () => accept(editor, await session(editor), await invited(editor));

  it("leaves the API's role no other way to an owner invite, or to a colleague's membership", async () => {
    const write = (role: string) =>
      as(
        boss,
        `INSERT INTO organizer_invite (organizer_id, email, role, token_hash, invited_by, expires_at)
         VALUES ($1, $2, $3, $4, $5, now() + interval '7 days')`,
        [org, `next${counter}@team.test`, role, randomBytes(32), boss],
      );
    await expect(write("owner")).rejects.toThrow(/row-level security/);
    await write("editor");
    await expect(
      as(boss, "UPDATE organizer_invite SET role = 'owner' WHERE organizer_id = $1", [org]),
    ).rejects.toThrow(/permission denied/);
    const colleague = "DELETE FROM organizer_member WHERE organizer_id = $1 AND staff_user_id = $2";
    await as(boss, colleague, [org, editor]);
    await as(boss, colleague, [org, boss]);
    expect(await roles()).toEqual({ [boss]: "owner", [editor]: "editor" });
    // Leaving stays the editor's own statement.
    await as(editor, colleague, [org, editor]);
    expect(await roles()).toEqual({ [boss]: "owner" });
  });

  it("works for ten minutes after a sign-in or a typed code, and asks again after that", async () => {
    const [almost, over] = [await session(boss, 9), await session(boss, 10)];
    expect((await inviteOwner(boss, over, "late@team.test"))[0]).toEqual({
      outcome: "reauth_required",
      invite_id: null,
    });
    expect(await history()).toEqual([]);
    expect((await inviteOwner(boss, almost, "soon@team.test"))[0]?.outcome).toBe("invited");
    await rows("UPDATE staff_session SET reauth_at = now() WHERE token_hash = $1", [over]);
    expect((await inviteOwner(boss, over, "late@team.test"))[0]?.outcome).toBe("invited");
    // One owner invite at a time: the later one took the place of the earlier.
    expect(
      await rows("SELECT email, role FROM organizer_invite WHERE organizer_id = $1", [org]),
    ).toEqual([{ email: "late@team.test", role: "owner" }]);
    expect(await history()).toEqual(["organizer.owner.invite", "organizer.owner.invite"]);
  });

  it("takes the place of an editor's invite to the same address, and leaves the others", async () => {
    for (const email of ["same@team.test", "other@team.test"]) {
      await rows(
        `INSERT INTO organizer_invite (organizer_id, email, role, token_hash, invited_by, expires_at)
         VALUES ($1, $2, 'editor', $3, $4, now() + interval '7 days')`,
        [org, email, randomBytes(32), boss],
      );
    }
    await inviteOwner(boss, await session(boss), "same@team.test");
    expect(
      await rows("SELECT email, role FROM organizer_invite WHERE organizer_id = $1 ORDER BY 1", [
        org,
      ]),
    ).toEqual([
      { email: "other@team.test", role: "editor" },
      { email: "same@team.test", role: "owner" },
    ]);
  });

  it("asks the accepting person's own session too, whatever the inviting one was", async () => {
    const token = await invited(editor);
    await expect(accept(editor, await session(editor, 10), token)).rejects.toMatchObject({
      code: "QI401",
    });
    expect(await roles()).toEqual({ [boss]: "owner", [editor]: "editor" });
    expect(await accept(editor, await session(editor), token)).toEqual([
      {
        org,
        org_name: "Handing Co",
        former_owner: await emailOf(boss),
        new_owner: await emailOf(editor),
      },
    ]);
    expect(await roles()).toEqual({ [boss]: "editor", [editor]: "owner" });
  });

  it("takes nothing but the caller's own live session", async () => {
    const ended = await session(boss);
    await rows("UPDATE staff_session SET revoked_at = now() WHERE token_hash = $1", [ended]);
    const token = await invited(editor);
    for (const wrong of [
      await session(editor),
      ended,
      randomBytes(32),
      null as unknown as Buffer,
    ]) {
      await expect(inviteOwner(boss, wrong, "x@team.test")).rejects.toMatchObject({
        code: "SS401",
      });
      await expect(remove(boss, wrong, editor)).rejects.toMatchObject({ code: "SS401" });
    }
    for (const wrong of [await session(boss), randomBytes(32), null as unknown as Buffer]) {
      await expect(accept(editor, wrong, token)).rejects.toMatchObject({ code: "SS401" });
    }
    expect(await roles()).toEqual({ [boss]: "owner", [editor]: "editor" });
  });

  it("refuses everybody but the present owner, in the seat of that organizer only", async () => {
    const [bossNow, editorNow] = [await session(boss), await session(editor)];
    const refused = { code: "QE403" };
    await expect(inviteOwner(editor, editorNow, "x@team.test")).rejects.toMatchObject(refused);
    await expect(remove(editor, editorNow, boss)).rejects.toMatchObject(refused);
    // Another organizer's owner, and this owner naming another organizer than the one of the seat.
    const other = await addMember(db.owner, ids.orgB, "owner");
    await expect(inviteOwner(other, await session(other), "x@team.test")).rejects.toMatchObject(
      refused,
    );
    await rows(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'editor')",
      [ids.orgA, editor],
    );
    for (const where of [ids.orgA, null as unknown as string]) {
      await expect(
        inviteOwner(boss, bossNow, "x@team.test", undefined, where),
      ).rejects.toMatchObject(refused);
      await expect(remove(boss, bossNow, editor, where)).rejects.toMatchObject(refused);
    }
    expect(await history()).toEqual([]);
  });

  it("finds nobody to remove in the owner, a stranger or nobody", async () => {
    const mine = await session(boss);
    for (const who of [boss, await addMember(db.owner, ids.orgB, "editor"), null]) {
      expect(await remove(boss, mine, who as string)).toEqual([
        { outcome: "not_found", org_name: "Handing Co", former_owner: null },
      ]);
    }
    expect(await roles()).toEqual({ [boss]: "owner", [editor]: "editor" });
  });

  it("asks for a fresh session for a former owner of this organizer, and for no other editor", async () => {
    // The colleague once owned another organizer, which counts for nothing here.
    const colleague = await addMember(db.owner, org, "editor");
    await rows(
      `INSERT INTO audit_log (actor_type, actor_id, organizer_id, action, target_type, target_id, before)
       VALUES ('staff', $1, $2, 'organizer.owner.transfer', 'organizer', $3, jsonb_build_object('owner', $4::text))`,
      [colleague, ids.orgB, ids.orgB, colleague],
    );
    await handOver();
    const old = await session(editor, 180);
    expect((await remove(editor, old, colleague))[0]).toEqual({
      outcome: "removed",
      org_name: "Handing Co",
      former_owner: null,
    });
    const before = await history();
    expect((await remove(editor, old, boss))[0]).toEqual({
      outcome: "reauth_required",
      org_name: "Handing Co",
      former_owner: null,
    });
    expect(await history()).toEqual(before);
    expect((await remove(editor, await session(editor), boss))[0]).toEqual({
      outcome: "removed",
      org_name: "Handing Co",
      former_owner: await emailOf(boss),
    });
    expect(await roles()).toEqual({ [editor]: "owner" });
  });

  describe("a new account", () => {
    const ARGON =
      "$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaGhhc2hoYXNoaGFzaA";
    const acceptNew = (token: Buffer) =>
      withPreIdentityContext(
        db.app,
        { kind: "invite", tokenHash: token.toString("hex") },
        async () =>
          (
            await db.app.query<{ staff_user_id: string; organizer_id: string | null }>(
              "SELECT * FROM accept_invite_new($1, NULL)",
              [ARGON],
            )
          ).rows[0],
      );

    it("is made by an owner's link and belongs to no organizer; the invite waits for its sign-in", async () => {
      const token = randomBytes(32);
      await inviteOwner(boss, await session(boss), `heir${counter}@team.test`, token);
      const made = await acceptNew(token);
      expect(made?.organizer_id).toBeNull();
      expect(await roles()).toEqual({ [boss]: "owner", [editor]: "editor" });
      expect(await history()).toEqual(["organizer.owner.invite"]);
      const heir = made?.staff_user_id ?? "";
      await accept(heir, await session(heir), token);
      expect(await roles()).toEqual({ [boss]: "editor", [editor]: "editor", [heir]: "owner" });
    });

    it("is not made when the person who sent the invite no longer owns the organizer", async () => {
      const token = randomBytes(32);
      const address = `stale${counter}@team.test`;
      await inviteOwner(boss, await session(boss), address, token);
      // An invite of the owner before last: `owner_invite` keeps one, so it is written here by hand.
      await rows("UPDATE organizer_invite SET invited_by = $1 WHERE token_hash = $2", [
        editor,
        token,
      ]);
      await expect(acceptNew(token)).rejects.toMatchObject({ code: "QI410" });
      expect(await rows("SELECT 1 FROM staff_user WHERE email = $1", [address])).toEqual([]);
    });
  });

  /** Runs `first`, and keeps its transaction open until `later`, started meanwhile on another connection, waits. */
  const crossing = async (
    who: string,
    first: () => Promise<unknown>,
    later: (client: Client) => Promise<unknown>,
  ) => {
    const { rows: here } = await second.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
    let answered: Promise<unknown> | undefined;
    await withRequestContext(db.app, { organizerId: org, staffUserId: who }, async () => {
      await first();
      answered = later(second).then(
        (value) => value,
        (error: unknown) => (error as { code?: string }).code,
      );
      await blocked(db.owner, here[0]?.pid ?? 0);
    });
    return answered;
  };

  describe("at the same moment", () => {
    it("somebody removed while accepting is out: the invite went with them", async () => {
      const token = await invited(editor);
      const [bossNow, editorNow] = [await session(boss), await session(editor)];
      const accepted = await crossing(
        boss,
        () => db.app.query("SELECT * FROM remove_member($1, $2, $3, NULL)", [bossNow, org, editor]),
        (client) => accept(editor, editorNow, token, client),
      );
      expect(accepted).toBe("QI410");
      expect(await roles()).toEqual({ [boss]: "owner" });
      expect(await history()).toEqual([
        "organizer.owner.invite",
        "organizer.member.remove",
        "organizer.member.invite_cancel",
      ]);
    });

    it("an owner whose organizer was just handed over removes nobody any more", async () => {
      const token = await invited(editor);
      const [bossNow, editorNow] = [await session(boss), await session(editor)];
      const { rows: here } = await second.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
      let removed: Promise<unknown> | undefined;
      await withPreIdentityContext(
        db.app,
        { kind: "invite", tokenHash: token.toString("hex") },
        async ({ promote }) => {
          await promote(editor);
          await db.app.query("SELECT * FROM accept_invite($1, NULL)", [editorNow]);
          removed = remove(boss, bossNow, editor, org, second).catch(
            (error: unknown) => (error as { code?: string }).code,
          );
          await blocked(db.owner, here[0]?.pid ?? 0);
        },
      );
      expect(await removed).toBe("QE403");
      expect(await roles()).toEqual({ [boss]: "editor", [editor]: "owner" });
    });

    it("somebody leaving while accepting ends as the owner: the organizer always has one", async () => {
      const token = await invited(editor);
      const editorNow = await session(editor);
      await crossing(
        editor,
        () =>
          db.app.query(
            "DELETE FROM organizer_member WHERE organizer_id = $1 AND staff_user_id = $2 AND role = 'editor'",
            [org, editor],
          ),
        (client) => accept(editor, editorNow, token, client),
      );
      expect(await roles()).toEqual({ [boss]: "editor", [editor]: "owner" });
    });
  });
});

/** The database as it was before the file, with an owner invite and an editor's one still open. */
describe.skipIf(TEST_DATABASE_URL === undefined)(
  "0242 on invites that are open when it runs",
  () => {
    let directory = "";
    let db: TestDatabase;

    beforeAll(async () => {
      directory = await mkdtemp(join(tmpdir(), "questify-pre-owner-changes-"));
      for (const file of await readdir(MIGRATIONS)) {
        if (file < FILE) await cp(join(MIGRATIONS, file), join(directory, file));
      }
      db = await createTestDatabase(directory);
    }, 300_000);
    afterAll(async () => {
      await db.close();
      await rm(directory, { recursive: true, force: true });
    });

    it("closes the owner's, with one entry in the history, and leaves the editor's", async () => {
      const { orgA } = await seedTwoTenants(db.owner);
      const boss = await addMember(db.owner, orgA, "owner");
      const open = async (email: string, role: string) =>
        (
          await db.owner.query<{ id: string }>(
            `INSERT INTO organizer_invite (organizer_id, email, role, token_hash, invited_by, expires_at)
           VALUES ($1, $2, $3, $4, $5, now() + interval '7 days') RETURNING id`,
            [orgA, email, role, randomBytes(32), boss],
          )
        ).rows[0]?.id;
      const owners = await open("next@team.test", "owner");
      const editors = await open("colleague@team.test", "editor");
      await db.owner.query(`BEGIN;\n${await readFile(join(MIGRATIONS, FILE), "utf8")}\nCOMMIT`);
      const { rows: left } = await db.owner.query("SELECT id FROM organizer_invite");
      expect(left).toEqual([{ id: editors }]);
      const { rows: entries } = await db.owner.query(
        "SELECT actor_type, organizer_id, target_id, after FROM audit_log WHERE action = 'organizer.member.invite_cancel'",
      );
      expect(entries).toEqual([
        {
          actor_type: "system",
          organizer_id: orgA,
          target_id: owners,
          after: { reason: "fresh_sign_in" },
        },
      ]);
    });
  },
);
