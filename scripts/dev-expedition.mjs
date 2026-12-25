// Live preview of the synthetic event for design work: the pages and the player app reload as their files change.
//
//   TEST_DATABASE_URL=postgres://…@127.0.0.1:<port>/postgres node scripts/dev-expedition.mjs
//   EXPEDITION_API_ORIGIN=http://127.0.0.1:4210 node scripts/dev-expedition.mjs     with an event that already runs
//
//   http://localhost:3301   web pages: event page, dashboard, console, kiosk, big screen
//   http://localhost:3302   player app, the same screens a phone shows
//   http://127.0.0.1:4311   accounts and sign-in codes
//
// The player app calls `/v1` on its own origin, so its port passes those calls to the web pages' forwarder, as `/play`
// does on the real site. Everything stays on this machine and disappears with the process.
import { spawn } from "node:child_process";
import { createServer, request as call } from "node:http";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const host = "127.0.0.1";
const WEB = Number(process.env.EXPEDITION_WEB_PORT ?? 3301);
const APP = Number(process.env.EXPEDITION_APP_PORT ?? 3302);
const METRO = Number(process.env.EXPEDITION_METRO_PORT ?? 3303);
const API = Number(process.env.EXPEDITION_API_PORT ?? 4310);
const MAIL = Number(process.env.EXPEDITION_MAIL_PORT ?? 4311);
const webOrigin = `http://localhost:${WEB}`;
const running = process.env.EXPEDITION_API_ORIGIN;
const children = [];

/** Only what a local server needs, so no real service is ever reached from here. */
const base = { PATH: process.env.PATH, HOME: process.env.HOME, LANG: process.env.LANG };

function launch(command, args, cwd, settings) {
  const child = spawn(command, args, {
    cwd,
    env: { ...base, ...settings },
    stdio: "inherit",
    detached: true,
  });
  children.push(child);
  child.once("exit", stop);
}

let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      // It has already ended.
    }
  }
  setTimeout(() => process.exit(), 4000).unref();
}

/** `/v1` goes to the web pages' forwarder as if the page had called it; the rest is the app's own bundle. */
function target(incoming) {
  const api = incoming.url.startsWith("/v1/");
  const headers = { ...incoming.headers, host: `localhost:${api ? WEB : METRO}` };
  if (api && headers.origin !== undefined) headers.origin = webOrigin;
  if (api) delete headers.referer;
  return {
    host: "localhost",
    port: api ? WEB : METRO,
    path: incoming.url,
    method: incoming.method,
    headers,
  };
}

function playerApp() {
  const server = createServer((incoming, outgoing) => {
    // The real site serves the app under /play; the development bundle has no such prefix.
    if (/^\/play(?=[/?]|$)/.test(incoming.url)) {
      outgoing.writeHead(302, { location: incoming.url.replace(/^\/play\/?/, "/") }).end();
      return;
    }
    const onward = call(target(incoming), (answer) => {
      outgoing.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(outgoing);
    });
    onward.on("error", () => outgoing.writeHead(502).end("The player app is still starting."));
    incoming.pipe(onward);
  });
  server.on("upgrade", (incoming, socket, head) => {
    const onward = call(target(incoming));
    onward.on("upgrade", (answer, remote, first) => {
      const lines = Object.entries(answer.headers).map(([name, value]) => `${name}: ${value}`);
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${lines.join("\r\n")}\r\n\r\n`);
      if (first.length > 0) socket.write(first);
      if (head.length > 0) remote.write(head);
      remote.pipe(socket).pipe(remote);
      remote.on("error", () => socket.destroy());
      socket.on("error", () => remote.destroy());
    });
    onward.on("error", () => socket.destroy());
    onward.end();
  });
  server.listen(APP, "localhost");
}

function startEvent() {
  if (process.env.TEST_DATABASE_URL === undefined)
    throw new Error("Set TEST_DATABASE_URL to a disposable PostgreSQL on this machine.");
  launch(process.execPath, ["scripts/expedition.mjs"], root, {
    TEST_DATABASE_URL: process.env.TEST_DATABASE_URL,
    EXPEDITION_WEB_PORT: String(WEB),
    EXPEDITION_API_PORT: String(API),
    EXPEDITION_MAIL_PORT: String(MAIL),
    EXPEDITION_WORLD: process.env.EXPEDITION_WORLD ?? "",
  });
}

// A closed terminal ends this process too: without it the two servers would keep their ports.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, stop);
if (running === undefined) startEvent();
launch(
  "pnpm",
  ["exec", "next", "dev", "-H", "localhost", "-p", String(WEB)],
  join(root, "apps/web"),
  {
    PLAYER_WEB_SESSION: "on",
    API_ORIGIN: running ?? `http://${host}:${API}`,
    DASHBOARD_ORIGIN: webOrigin,
    EXPEDITION_LOCAL_LINKS: "on",
    DEV_DISK_CACHE: "off",
    NEXT_TELEMETRY_DISABLED: "1",
  },
);
launch(
  "pnpm",
  ["exec", "expo", "start", "--web", "--port", String(METRO)],
  join(root, "apps/app"),
  {
    BROWSER: "none",
    EXPO_NO_TELEMETRY: "1",
  },
);
playerApp();
