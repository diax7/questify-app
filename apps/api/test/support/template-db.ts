import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { Client } from "pg";
import { migrate } from "#src/db/migrate";

/**
 * Test databases are copies of one that is already migrated. Running every migration takes seconds on a quiet machine
 * and a minute on a busy one, and it grows with each file; a copy takes a fraction of a second. The first run after a
 * change builds the template, and every later test file, in any checkout with the same files, copies it.
 */

const API_ROOT = join(import.meta.dirname, "..", "..");
/** The files every environment runs. A test that stops half way has a folder of its own, and is migrated from nothing. */
export const MIGRATIONS = join(API_ROOT, "migrations");
/** What else decides how the finished database looks. */
const ALSO = [join(API_ROOT, "db", "roles.sql"), join(API_ROOT, "src", "db", "migrate.ts")];
const NAME = /^questify_template_[0-9a-f]{16}$/;
/** First half of the advisory lock's key; the second half is the template's own. Held shared by those who copy it. */
const LOCK = 7_361_904;
/** Every edit of a migration makes another template; this many of the newest are kept. */
const KEPT = 8;

const today = (): string => new Date().toISOString().slice(0, 10);

/** The template's name for a folder of migrations: any changed file is another name, and so is another day (`now()`). */
export async function templateName(directory: string, day: string): Promise<string> {
  const names = (await readdir(directory)).filter((name) => name.endsWith(".sql")).toSorted();
  const files = [...ALSO, ...names.map((name) => join(directory, name))];
  const texts = await Promise.all(files.map((file) => readFile(file, "utf8")));
  const hash = createHash("sha256").update(day);
  texts.forEach((text, index) => hash.update(`\0${basename(files[index] ?? "")}\0${text}`));
  return `questify_template_${hash.digest("hex").slice(0, 16)}`;
}

const lockKeys = (template: string): [number, number] => [
  LOCK,
  Number.parseInt(template.slice(-7), 16),
];

/** Closed to connections is the last step of a build, so an unfinished one is never copied. */
async function isReady(admin: Client, template: string): Promise<boolean> {
  const { rowCount } = await admin.query(
    "SELECT 1 FROM pg_database WHERE datname = $1 AND datistemplate AND NOT datallowconn",
    [template],
  );
  return rowCount === 1;
}

async function dropOldTemplates(admin: Client): Promise<void> {
  const { rows } = await admin.query<{ name: string }>(
    "SELECT datname AS name FROM pg_database WHERE datname LIKE 'questify_template_%' ORDER BY oid DESC OFFSET $1",
    [KEPT - 1],
  );
  for (const { name } of rows.filter((row) => NAME.test(row.name))) {
    const { rows: locks } = await admin.query<{ free: boolean }>(
      "SELECT pg_try_advisory_lock($1, $2) AS free",
      lockKeys(name),
    );
    if (locks[0]?.free !== true) continue;
    try {
      await admin.query(`ALTER DATABASE ${name} WITH IS_TEMPLATE false`);
      await admin.query(`DROP DATABASE ${name}`);
    } finally {
      await admin.query("SELECT pg_advisory_unlock($1, $2)", lockKeys(name));
    }
  }
}

/** Opens the owner's connection to a database of the test server. */
export type Open = (database: string) => Promise<Client>;

async function build(admin: Client, open: Open, template: string, day: string): Promise<void> {
  // What a build that was killed left behind.
  await admin.query(`DROP DATABASE IF EXISTS ${template} WITH (FORCE)`);
  await dropOldTemplates(admin);
  await admin.query(`CREATE DATABASE ${template}`);
  const owner = await open(template);
  try {
    await migrate(owner, MIGRATIONS);
  } finally {
    await owner.end();
  }
  if ((await templateName(MIGRATIONS, day)) !== template) {
    throw new Error("A migration changed while the test database was built. Run the tests again.");
  }
  await admin.query(`ALTER DATABASE ${template} WITH ALLOW_CONNECTIONS false IS_TEMPLATE true`);
}

/** Builds the template of today's files unless it is there, one builder at a time, and returns its name. */
export async function prepareTemplate(admin: Client, open: Open): Promise<string> {
  const day = today();
  const template = await templateName(MIGRATIONS, day);
  if (await isReady(admin, template)) return template;
  await admin.query("SELECT pg_advisory_lock($1, $2)", lockKeys(template));
  try {
    if (!(await isReady(admin, template))) await build(admin, open, template, day);
  } finally {
    await admin.query("SELECT pg_advisory_unlock($1, $2)", lockKeys(template));
  }
  return template;
}

/** A copy has the template's content, but not the rights on the database itself, which 0014 and 0200 narrow. */
async function copyRights(admin: Client, template: string, name: string): Promise<void> {
  const { rows } = await admin.query<{ line: string }>(
    `SELECT format('GRANT %s ON DATABASE %I TO %s', a.privilege_type, $2::text,
                   CASE a.grantee WHEN 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END) AS line
     FROM pg_database d, aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a WHERE d.datname = $1`,
    [template, name],
  );
  const grants = rows.map((row) => row.line);
  await admin.query([`REVOKE ALL ON DATABASE ${name} FROM PUBLIC`, ...grants].join(";\n"));
}

/** Creates the database `name` as every migration leaves it. */
export async function createFromTemplate(admin: Client, open: Open, name: string): Promise<void> {
  const template = await prepareTemplate(admin, open);
  await admin.query("SELECT pg_advisory_lock_shared($1, $2)", lockKeys(template));
  try {
    await admin.query(`CREATE DATABASE ${name} TEMPLATE ${template}`);
    await copyRights(admin, template, name);
  } finally {
    await admin.query("SELECT pg_advisory_unlock_shared($1, $2)", lockKeys(template));
  }
}
