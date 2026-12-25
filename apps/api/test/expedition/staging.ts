// Fills a new, empty database beside staging's own with the demo world, for people who try Questify there. Bundled by
// scripts/demo/staging-world.mjs and run inside the API container, with that server's settings and DATABASE_ADMIN_URL:
//   node staging-world.mjs <new database name>
// Made-up people only (ADR-810): their addresses end in .test, which nobody can receive.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { Client, Pool } from "pg";
import { hashPassword } from "#src/auth/password";
import { loadConfig, type AppConfig } from "#src/config";
import { mediaPoolOptions } from "#src/db/pool-options";
import { createMediaStore } from "#src/storage/media-store";
import { loadWordLists } from "#test/expedition/word-lists";
import { seedWorld } from "#test/expedition/world";

const MIGRATE = process.env["MIGRATE_CLI"] ?? "/srv/migrate.cjs";
const say = (line: string) => process.stdout.write(`world: ${line}\n`);

function need(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") throw new Error(`${name} is not set.`);
  return value;
}

/** The same server and account, another database. */
function beside(url: string, name: string): string {
  const other = new URL(url);
  other.pathname = `/${name}`;
  return other.href;
}

async function connected(url: string): Promise<Client> {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

async function makeDatabase(adminUrl: string, name: string): Promise<void> {
  const admin = await connected(adminUrl);
  try {
    const known = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (known.rows.length === 0) await admin.query(`CREATE DATABASE ${name}`);
  } finally {
    await admin.end();
  }
  const run = spawnSync("node", [MIGRATE], {
    env: { ...process.env, DATABASE_ADMIN_URL: beside(adminUrl, name) },
    encoding: "utf8",
  });
  if (run.status !== 0) throw new Error(`The migrations stopped: ${run.stderr.slice(-300)}`);
}

/** Nobody signs in with the password that stands in the tests: each account's own person chooses one by email. */
async function closeAccounts(owner: Client): Promise<void> {
  await owner.query("UPDATE staff_user SET password_hash = $1", [
    await hashPassword(randomBytes(32).toString("base64url")),
  ]);
}

/** Location quests stay off until the stores know of them (docs/RUNBOOK.md, "Location switch"). */
const locationOff = (owner: Client) =>
  owner.query(
    "UPDATE platform_setting SET value = value - 'locationQuests' WHERE key = 'features'",
  );

async function fill(config: AppConfig, name: string): Promise<void> {
  if (config.storage === undefined) throw new Error("The media database is not set.");
  const owner = await connected(beside(need("DATABASE_ADMIN_URL"), name));
  const media = new Pool(mediaPoolOptions(config.storage.databaseUrl));
  try {
    const { rows } = await owner.query<{ n: number }>("SELECT count(*)::int AS n FROM player");
    if (rows[0]?.n !== 0) throw new Error("There are players already: name a new database.");
    const appUrl = beside(config.databaseUrl, name);
    const store = createMediaStore(media, {
      origin: config.storage.origin,
      secret: config.storage.urlSecret,
      log: () => undefined,
    });
    const db = { owner, app: owner, outsider: owner, appUrl, close: () => Promise.resolve() };
    const { trail } = await seedWorld(db, store, {
      auth: { secret: config.auth.secret, keyId: config.auth.keyId },
      qrSecret: config.qrSecret,
      rewardCodes: config.rewardCodes,
    });
    await locationOff(owner);
    await closeAccounts(owner);
    say(`event ${trail.orgId} ${trail.eventId}`);
    await loadWordLists(owner);
  } finally {
    await media.end();
    await owner.end();
  }
}

async function main([name = ""]: readonly string[]): Promise<void> {
  if (!/^questify_[a-z0-9_]{1,40}$/.test(name))
    throw new Error("Name the new database: questify_…");
  const config = loadConfig(process.env);
  await makeDatabase(need("DATABASE_ADMIN_URL"), name);
  say("tables ready");
  const started = Date.now();
  await fill(config, name);
  say(`ready in ${Math.round((Date.now() - started) / 1000)} s`);
}

main(process.argv.slice(2)).catch((error: unknown) => {
  say(`stopped: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
