// Private demonstration. All data, including the mailbox, disappears when this process stops.
// It starts with the full demo world; EXPEDITION_WORLD=small starts one event with a handful of players instead.
import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, existsSync } from "node:fs";
import { once } from "node:events";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:net";

const root = join(import.meta.dirname, "..");
const web = join(root, "apps/web");
const standalone = join(web, ".next/standalone/apps/web");
const pgImage =
  "postgres:17.12-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325";
const address = "127.0.0.1";
// Two private instances can be compared on the same host without sharing a database or inbox.
const journal = process.argv.includes("--journal");
const webPort = journal ? 3298 : 3297;
const apiPort = journal ? 4210 : 4200;
const mailPort = journal ? 4211 : 4201;
const webOrigin = "http://localhost:" + webPort;
const apiOrigin = "http://127.0.0.1:" + apiPort;
const guide = "http://127.0.0.1:" + mailPort + "/";
const children = [];
let database;
let stopped = false;

async function checkPort(port, host) {
  const check = createServer();
  check.listen(port, host);
  try {
    await once(check, "listening");
  } catch {
    throw new Error(`Port ${port} is already occupied. Check for an existing preview at ${guide}`);
  }
  check.close();
}

function build() {
  if (
    !existsSync(join(standalone, "server.js")) ||
    !existsSync(join(web, "public/play/index.html")) ||
    process.argv.includes("--build")
  ) {
    for (const task of ["build:play", "build"]) {
      execFileSync("pnpm", ["--filter", "@questify/web", task], {
        cwd: root,
        env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
        stdio: "inherit",
      });
    }
  }
  for (const folder of [".next/static", "public"]) {
    cpSync(join(web, folder), join(standalone, folder), { recursive: true });
  }
}

function docker(...args) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

async function startDatabase() {
  const password = randomBytes(24).toString("hex");
  database = docker(
    "run",
    "--rm",
    "-d",
    "--tmpfs",
    "/var/lib/postgresql/data:rw,size=1g",
    "-p",
    address + "::5432",
    "-e",
    "POSTGRES_PASSWORD=" + password,
    pgImage,
  );
  const published = docker("port", database, "5432/tcp");
  if (!/^127\.0\.0\.1:\d+$/.test(published)) throw new Error("Missing private database listener.");
  for (let i = 0; i < 60; i++) {
    if (stopped) break;
    try {
      docker("exec", database, "pg_isready", "-q", "-U", "postgres", "-h", address);
      return `postgres://postgres:${password}@${published}/postgres`;
    } catch {
      await delay(500);
    }
  }
  throw new Error("The disposable database did not start.");
}

async function stopChild(child) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  const closed = once(child, "close");
  child.kill("SIGTERM");
  const timer = setTimeout(() => child.kill("SIGKILL"), 10000);
  try {
    await closed;
  } finally {
    clearTimeout(timer);
  }
}

async function stop() {
  if (stopped) return;
  stopped = true;
  await Promise.allSettled(children.map(stopChild));
  if (database) docker("stop", "-t", "5", database);
}

function launch(cwd, file, settings) {
  // Whitelist the small environment for both servers so no production services are inherited.
  const child = spawn(process.execPath, [file], {
    cwd,
    detached: true,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, LANG: process.env.LANG, ...settings },
    stdio: "inherit",
  });
  children.push(child);
  child.once("exit", () => {
    if (!stopped) {
      process.exitCode = 1;
      stop();
    }
  });
  child.once("error", (error) => {
    process.stderr.write(error.message + "\n");
    process.exitCode = 1;
    stop();
  });
}

/** Every migration and the demo world come first, so a busy machine is given up to four minutes. */
async function ready(url) {
  for (let attempt = 0; attempt < 320; attempt++) {
    if (stopped) break;
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) }).catch(() => null);
    await response?.body?.cancel();
    if (response?.ok) return;
    await delay(750);
  }
  throw new Error("Preview service not ready at " + url);
}

async function start() {
  await Promise.all([
    checkPort(webPort, "localhost"),
    checkPort(apiPort, address),
    checkPort(mailPort, address),
  ]);
  build();
  const connection = await startDatabase();
  launch(root, "scripts/expedition.mjs", {
    TEST_DATABASE_URL: connection,
    EXPEDITION_WEB_PORT: String(webPort),
    EXPEDITION_API_PORT: String(apiPort),
    EXPEDITION_MAIL_PORT: String(mailPort),
    EXPEDITION_WORLD: process.env.EXPEDITION_WORLD ?? "",
  });
  await ready(guide);
  launch(standalone, "server.js", {
    HOSTNAME: "localhost",
    PORT: String(webPort),
    PLAYER_WEB_SESSION: "on",
    API_ORIGIN: apiOrigin,
    DASHBOARD_ORIGIN: webOrigin,
    EXPEDITION_LOCAL_LINKS: "on",
    NEXT_TELEMETRY_DISABLED: "1",
  });
  await ready(webOrigin + "/en/e/LANTERN");
  process.stdout.write(
    "Ready. Start at " + guide + " and keep it open for test codes. Ctrl+C resets the rehearsal.\n",
  );
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
try {
  await start();
} catch (error) {
  if (!stopped) {
    process.stderr.write(error.message + "\n");
    process.exitCode = 1;
  }
  stop();
}
