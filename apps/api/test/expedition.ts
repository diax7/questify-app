// Isolated development preview. Only this process holds the synthetic mailbox.
import { createServer } from "node:http";
import { once } from "node:events";
import { pictureDoor } from "#test/expedition/picture-door";
import { startMediaFixture, type MediaFixture } from "#test/storage/media-test-store";
import { createTestDatabase, TEST_DATABASE_URL, type TestDatabase } from "#test/support/test-db";
import { PASSWORD, startApp, type TestApp } from "#test/support/auth-app";
import { seedExpedition } from "#test/expedition-seed";
import { SMALL_ACCOUNTS, WORLD_ACCOUNTS } from "#test/expedition/accounts";
import { guidePage } from "#test/expedition/guide";
import { keptWorld, noteWorld, type SeededEvent, type World } from "#test/expedition/kept-world";
import { loadWordLists } from "#test/expedition/word-lists";
import { seedWorld } from "#test/expedition/world";

function port(name: string, fallback: number) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1024 || value > 65535) throw new Error("Invalid " + name);
  return value;
}

const apiPort = port("EXPEDITION_API_PORT", 4200);
const mailPort = port("EXPEDITION_MAIL_PORT", 4201);
const web = "http://localhost:" + port("EXPEDITION_WEB_PORT", 3297);
const host = "127.0.0.1";
/** The full world unless the short one is asked for (`EXPEDITION_WORLD=small`): one event with a handful of players. */
const small = process.env["EXPEDITION_WORLD"] === "small";
/** Where the world is remembered between two starts (`kept-world.ts`); unset, it goes with this process. */
const keep = process.env["EXPEDITION_KEEP"];
const page = guidePage({
  web,
  password: PASSWORD,
  accounts: small ? SMALL_ACCOUNTS : WORLD_ACCOUNTS,
});

async function seed(db: TestDatabase, { store }: MediaFixture): Promise<SeededEvent> {
  if (small) return seedExpedition(db.owner);
  const started = Date.now();
  const { orgId, eventId } = (await seedWorld(db, store)).trail;
  process.stdout.write(`Demo world ready in ${Math.round((Date.now() - started) / 1000)} s\n`);
  return { orgId, eventId };
}

async function newWorld(): Promise<World> {
  const db = await createTestDatabase();
  // A picture's link leads to the pages' own address: they pass it on to this server.
  const media = await startMediaFixture(web);
  try {
    const world = { db, media, event: await seed(db, media) };
    if (keep !== undefined) await noteWorld(keep, world);
    return world;
  } catch (error) {
    await media.close();
    await db.close();
    throw error;
  }
}

function requireLocalDatabase() {
  const database = new URL(TEST_DATABASE_URL ?? "about:blank");
  if (
    !["postgres:", "postgresql:"].includes(database.protocol) ||
    database.hostname !== host ||
    database.search !== "" ||
    database.pathname !== "/postgres" ||
    !database.port ||
    database.port === "5432"
  ) {
    throw new Error(
      "Set TEST_DATABASE_URL to a disposable PostgreSQL instance at 127.0.0.1 on a dedicated test port, database /postgres.",
    );
  }
}

function mailbox(api: TestApp, event: SeededEvent) {
  return createServer((request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
    );
    response.setHeader("X-Content-Type-Options", "nosniff");
    if (request.method !== "GET" || request.headers.host !== host + ":" + mailPort) {
      response.writeHead(403).end();
    } else if (request.url === "/") {
      response.writeHead(200, { "Content-Type": "text/html;charset=utf-8" }).end(page);
    } else if (request.url === "/mail") {
      const codes = new Map<string, string>();
      for (const { to, text } of api.mail.sent) {
        const code = /(?<![0-9])[0-9]{6}(?![0-9])/.exec(text)?.[0];
        if (code !== undefined) codes.set(to, code);
      }
      response
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify({ ...event, codes: Object.fromEntries(codes) }));
    } else {
      response.writeHead(404).end();
    }
  });
}

async function main() {
  requireLocalDatabase();
  const kept = keep === undefined ? undefined : await keptWorld(keep, web);
  const { db, media, event } = kept ?? (await newWorld());
  let api: TestApp | undefined;
  let door: ReturnType<typeof pictureDoor> | undefined;
  let inbox: ReturnType<typeof mailbox> | undefined;
  let stopping = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    inbox?.close();
    door?.close();
    await api?.close();
    // Closing drops the databases of a new world; one that is kept only loses its connections, with the process.
    if (keep !== undefined) process.exit();
    await media.close();
    await db.close();
  }
  try {
    api = await startApp(db, false, { dashboardOrigin: web }, { storage: media.store });
    const inside = new URL(await api.app.listen({ port: 0, host }));
    door = pictureDoor({ host, api: Number(inside.port), origin: web });
    door.listen(apiPort, host);
    inbox = mailbox(api, event);
    inbox.listen(mailPort, host);
    await once(inbox, "listening");
    process.stdout.write(
      `Private guide and test inbox http://${host}:${mailPort}/ · API http://${host}:${apiPort} · web origin ${web}\n`,
    );
    if (!small) {
      void loadWordLists(db.owner).catch((error: unknown) => {
        if (!stopping) process.stderr.write(`The word lists did not load: ${String(error)}\n`);
      });
    }
  } catch (error) {
    process.stderr.write(`${String(error)}\n`);
    process.exitCode = 1;
    await stop();
    return;
  }
  process.once("SIGINT", () => void stop());
  process.once("SIGTERM", () => void stop());
}

await main();
