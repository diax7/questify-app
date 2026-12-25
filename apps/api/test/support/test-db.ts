import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "pg";
import { migrate } from "#src/db/migrate";
import { MIGRATIONS, createFromTemplate, prepareTemplate } from "#test/support/template-db";

/** Admin connection string of a throw-away PostgreSQL server. Integration tests are skipped when it is not set. */
export const TEST_DATABASE_URL = process.env["TEST_DATABASE_URL"];

// In CI the database tests are the security proof (outsider, isolation, sign-in). A missing database must turn CI red,
// never quietly skip them.
if (process.env["CI"] !== undefined && TEST_DATABASE_URL === undefined) {
  throw new Error(
    "TEST_DATABASE_URL is not set in CI, so the database and security tests would be skipped.",
  );
}

const API_ROOT = join(import.meta.dirname, "..", "..");
const ROLE_PASSWORD = "test-only-password";
const ROLE_SETUP_LOCK = 7_361_903;
/** No test file runs this long; an older database was left by a run that was killed before it could drop it. */
const STALE_AFTER_SECONDS = 2 * 60 * 60;
/** How many leftovers one new database sweeps, so a large backlog never slows one test file down much. */
const SWEEP_LIMIT = 20;
/** How long closing waits for a test's own connections to finish closing before it forces the drop. */
const LINGER_MS = 2000;
const LINGER_STEP_MS = 20;
const NAME = /^questify_test_(?:media_)?(?:([0-9]{10})_)?[0-9a-f]{12}$/;
/** The comment on a test database that no sweep takes. */
const KEPT = "kept";

/**
 * Drops test databases left behind by killed runs (a mutation run that was stopped, a crash): names carry their
 * creation time, and anything older than two hours, or from before names carried it, is a leftover. Without this, each
 * killed run leaves its databases and the local server's disk only grows. One that someone is connected to is in use,
 * however old, and one that is kept (`keepTestDatabases`) stays also while its server is off.
 */
async function sweepLeftovers(admin: Client): Promise<void> {
  const { rows } = await admin.query<{ datname: string }>(
    `SELECT d.datname FROM pg_database d WHERE d.datname LIKE 'questify_test_%'
       AND shobj_description(d.oid, 'pg_database') IS DISTINCT FROM $1
       AND NOT EXISTS (SELECT 1 FROM pg_stat_activity a WHERE a.datid = d.oid) ORDER BY d.oid`,
    [KEPT],
  );
  const now = Math.floor(Date.now() / 1000);
  const stale = rows
    .map((row) => row.datname)
    .filter((name) => {
      const born = NAME.exec(name)?.[1];
      return NAME.test(name) && (born === undefined || now - Number(born) > STALE_AFTER_SECONDS);
    })
    .slice(0, SWEEP_LIMIT);
  for (const name of stale) {
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  }
}

export type TestDatabase = Readonly<{
  /** The migration owner (a superuser here). */
  owner: Client;
  /** The running API's role: subject to row-level security. */
  app: Client;
  /** A role with no rights at all. */
  outsider: Client;
  /** Connection string for the API's role, for tests that need a pool. */
  appUrl: string;
  close: () => Promise<void>;
}>;

function urlFor(base: string, database: string, user?: string): string {
  const url = new URL(base);
  url.pathname = `/${database}`;
  if (user !== undefined) {
    url.username = user;
    url.password = ROLE_PASSWORD;
  }
  return url.toString();
}

async function connect(url: string): Promise<Client> {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

/**
 * A second connection of the migration owner on the same test database, for a test that holds a lock or a transaction open
 * on one connection while the code under test works on another. The caller ends it.
 */
export async function connectAsOwner(db: TestDatabase): Promise<Client> {
  const url = new URL(db.appUrl);
  const base = new URL(TEST_DATABASE_URL ?? "");
  url.username = base.username;
  url.password = base.password;
  return connect(url.toString());
}

/** The roles, which the whole server shares, so test files running in parallel set them one at a time. */
async function setUpRoles(admin: Client): Promise<void> {
  await admin.query("SELECT pg_advisory_lock($1)", [ROLE_SETUP_LOCK]);
  try {
    await admin.query(await readFile(join(API_ROOT, "db", "roles.sql"), "utf8"));
    await admin.query(`ALTER ROLE questify_app PASSWORD '${ROLE_PASSWORD}'`);
    await admin.query(`ALTER ROLE questify_outsider PASSWORD '${ROLE_PASSWORD}'`);
  } finally {
    await admin.query("SELECT pg_advisory_unlock($1)", [ROLE_SETUP_LOCK]);
  }
}

const openAsOwner = (database: string): Promise<Client> =>
  connect(urlFor(TEST_DATABASE_URL ?? "", database));

/** Builds what the test databases are copied from (`template-db.ts`), so that no test file waits for it. */
export async function prepareTestDatabases(url: string): Promise<void> {
  const admin = await connect(url);
  try {
    await setUpRoles(admin);
    await prepareTemplate(admin, openAsOwner);
  } finally {
    await admin.end();
  }
}

/**
 * Creates a fresh database with every migration applied and connects the three roles. A test of an upgrade gives its own
 * folder of migrations, which are run one by one.
 */
export async function createTestDatabase(migrationDirectory = MIGRATIONS): Promise<TestDatabase> {
  if (TEST_DATABASE_URL === undefined) {
    throw new Error("TEST_DATABASE_URL is not set.");
  }
  const name = `questify_test_${Math.floor(Date.now() / 1000)}_${randomBytes(6).toString("hex")}`;
  const admin = await connect(TEST_DATABASE_URL);
  await sweepLeftovers(admin);
  await setUpRoles(admin);
  if (migrationDirectory === MIGRATIONS) await createFromTemplate(admin, openAsOwner, name);
  else await admin.query(`CREATE DATABASE ${name}`);
  const owner = await openAsOwner(name);
  if (migrationDirectory !== MIGRATIONS) await migrate(owner, migrationDirectory);
  // 0200 revokes CONNECT from PUBLIC; the outsider stands for a stranger who got a connection anyway, so its one right
  // here is to connect (a test that stops before 0200 needs no grant, and the grant changes nothing there).
  await owner.query(`GRANT CONNECT ON DATABASE ${name} TO questify_outsider`);
  return connectRoles(owner, name, () => dropWhenQuiet(admin, name));
}

async function connectRoles(
  owner: Client,
  name: string,
  after: () => Promise<void>,
): Promise<TestDatabase> {
  const app = await connect(urlFor(TEST_DATABASE_URL ?? "", name, "questify_app"));
  const outsider = await connect(urlFor(TEST_DATABASE_URL ?? "", name, "questify_outsider"));
  return {
    owner,
    app,
    outsider,
    appUrl: urlFor(TEST_DATABASE_URL ?? "", name, "questify_app"),
    close: async () => {
      await Promise.all([owner.end(), app.end(), outsider.end()]);
      await after();
    },
  };
}

/** Opens a test database that an earlier process left, with the migrations that came since. Closing leaves it there again. */
export async function reopenTestDatabase(name: string): Promise<TestDatabase> {
  if (!NAME.test(name)) throw new Error("Not a test database.");
  const admin = await connect(TEST_DATABASE_URL ?? "");
  await setUpRoles(admin).finally(() => admin.end());
  const owner = await openAsOwner(name);
  try {
    await migrate(owner, MIGRATIONS);
  } catch (error) {
    await owner.end();
    throw error;
  }
  return connectRoles(owner, name, () => Promise.resolve());
}

/**
 * Says of test databases whether they are kept: a demo world outlives the run that made it, and the sweep of another
 * run must not take it. Passes over a name that is no test database's, or that is not there.
 */
export async function keepTestDatabases(names: readonly string[], kept: boolean): Promise<void> {
  const admin = await connect(TEST_DATABASE_URL ?? "");
  try {
    const { rows } = await admin.query<{ datname: string }>(
      "SELECT datname FROM pg_database WHERE datname = ANY($1)",
      [names.filter((name) => NAME.test(name))],
    );
    for (const { datname } of rows) {
      await admin.query(`COMMENT ON DATABASE ${datname} IS ${kept ? `'${KEPT}'` : "NULL"}`);
    }
  } finally {
    await admin.end();
  }
}

/**
 * Drops a test database once its connections are gone. A test's own pool resolves `end()` before its sockets close;
 * forcing the drop then would terminate them and the pool would raise that as an unhandled error. Wait for them to go,
 * then force whatever is left.
 */
async function dropWhenQuiet(admin: Client, name: string): Promise<void> {
  for (let waited = 0; waited < LINGER_MS; waited += LINGER_STEP_MS) {
    const { rows } = await admin.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = $1",
      [name],
    );
    if (rows[0]?.n === 0) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, LINGER_STEP_MS));
  }
  await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
  await admin.end();
}

export type MediaTestDatabase = Readonly<{
  /** The media database's owner (a superuser here). */
  owner: Client;
  /** Connection string for `questify_media_app`, for the media pool under test. */
  appUrl: string;
  /** The database's name, for tests that try to reach it as another role. */
  name: string;
  close: () => Promise<void>;
}>;

/**
 * The second throw-away database (T-814, plan section 4.1): on the same server as TEST_DATABASE_URL, the media series
 * applied, `questify_media_app` created under the role lock. In CI the one PostgreSQL service serves both.
 */
export async function createMediaTestDatabase(): Promise<MediaTestDatabase> {
  if (TEST_DATABASE_URL === undefined) {
    throw new Error("TEST_DATABASE_URL is not set.");
  }
  const name = `questify_test_media_${Math.floor(Date.now() / 1000)}_${randomBytes(6).toString("hex")}`;
  const admin = await connect(TEST_DATABASE_URL);
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.query("SELECT pg_advisory_lock($1)", [ROLE_SETUP_LOCK]);
  try {
    await admin.query(await readFile(join(API_ROOT, "db", "roles.sql"), "utf8"));
    await admin.query(await readFile(join(API_ROOT, "db", "media-roles.sql"), "utf8"));
    await admin.query(`ALTER ROLE questify_media_app PASSWORD '${ROLE_PASSWORD}'`);
  } finally {
    await admin.query("SELECT pg_advisory_unlock($1)", [ROLE_SETUP_LOCK]);
  }
  return openMediaTestDatabase(name, () => dropWhenQuiet(admin, name));
}

/** Opens a media test database by name, with every migration of its series; without `after`, closing leaves it there. */
export async function openMediaTestDatabase(
  name: string,
  after: () => Promise<void> = () => Promise.resolve(),
): Promise<MediaTestDatabase> {
  if (!NAME.test(name)) throw new Error("Not a test database.");
  const owner = await openAsOwner(name);
  await migrate(owner, join(API_ROOT, "media-migrations"), { series: "media" });
  return {
    owner,
    appUrl: urlFor(TEST_DATABASE_URL ?? "", name, "questify_media_app"),
    name,
    close: async () => {
      await owner.end();
      await after();
    },
  };
}

/** A URL for `role` (the shared test password) on `database` of the test server, to try a connection the rules refuse. */
export const roleUrl = (database: string, role: string): string =>
  urlFor(TEST_DATABASE_URL ?? "", database, role);

/** Inserts two organizers with an event each and returns their ids (as the owner, bypassing the rules on purpose). */
export async function seedTwoTenants(owner: Client): Promise<{
  orgA: string;
  orgB: string;
  eventA: string;
  eventB: string;
  playerA: string;
  playerB: string;
}> {
  const one = async (sql: string, values: unknown[] = []): Promise<string> => {
    const { rows } = await owner.query<{ id: string }>(sql, values);
    return rows[0]?.id ?? "";
  };
  const orgA = await one(
    "INSERT INTO organizer (name, slug) VALUES ('Najd Events', 'najd') RETURNING id",
  );
  const orgB = await one(
    "INSERT INTO organizer (name, slug) VALUES ('Tabuk Fest', 'tabuk') RETURNING id",
  );
  const eventA = await one(
    "INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at) VALUES ($1, 'NAJD1', 'Tech Fest', 'live', now() - interval '1 hour', now() + interval '30 days') RETURNING id",
    [orgA],
  );
  const eventB = await one(
    "INSERT INTO event (organizer_id, join_code, name_en, status, access, starts_at, ends_at) VALUES ($1, 'TABUK1', 'Winter Fest', 'live', 'private', now() - interval '1 hour', now() + interval '30 days') RETURNING id",
    [orgB],
  );
  const playerA = await one("INSERT INTO player (username) VALUES ('sara_k') RETURNING id");
  const playerB = await one("INSERT INTO player (username) VALUES ('khalid_m') RETURNING id");
  await owner.query(
    "INSERT INTO player_contact (player_id, email) VALUES ($1, 'sara@example.com'), ($2, 'khalid@example.com')",
    [playerA, playerB],
  );
  await owner.query(
    "INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3)",
    [orgA, eventA, playerA],
  );
  await owner.query(
    "INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3)",
    [orgB, eventB, playerB],
  );
  return { orgA, orgB, eventA, eventB, playerA, playerB };
}

let memberCounter = 0;

/**
 * A staff account that belongs to an organizer, for tests that act in an organizer's name: the database opens an
 * organizer only to its members (migration 0008, "no staff member, no tenant").
 */
export async function addMember(
  owner: Client,
  organizerId: string,
  role: "owner" | "editor" = "owner",
  eventScope: string[] | null = null,
): Promise<string> {
  memberCounter += 1;
  const { rows } = await owner.query<{ id: string }>(
    "INSERT INTO staff_user (email, password_hash) VALUES ($1, 'unused') RETURNING id",
    [`member${memberCounter}.${randomBytes(3).toString("hex")}@team.test`],
  );
  const id = rows[0]?.id ?? "";
  await owner.query(
    "INSERT INTO organizer_member (organizer_id, staff_user_id, role, event_scope) VALUES ($1, $2, $3, $4)",
    [organizerId, id, role, eventScope],
  );
  return id;
}

/**
 * A signed-in dashboard session of a staff account, opened this many minutes ago.
 * @returns the hash of its token, as the database functions take it.
 */
export async function addStaffSession(
  owner: Client,
  staffUserId: string,
  minutesAgo = 0,
): Promise<Buffer> {
  const tokenHash = randomBytes(32);
  await owner.query(
    `INSERT INTO staff_session (staff_user_id, token_hash, created_at)
     VALUES ($1, $2, now() - make_interval(mins => $3))`,
    [staffUserId, tokenHash, minutesAgo],
  );
  return tokenHash;
}
