import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";

const API_ROOT = join(import.meta.dirname, "..", "..");
/** Generous, because only a server that hangs gets this far: one that fails to start ends by itself and is seen at once. */
export const START_TIMEOUT_MS = 150_000;

/** Settings the server refuses to start without. Synthetic: no address, key or secret here opens anything. */
const SETTINGS = {
  NODE_ENV: "test",
  HOST: "127.0.0.1",
  AUTH_SECRET: "a".repeat(32),
  QR_SECRET: "q".repeat(32),
  REWARD_CODE_SECRET: "r".repeat(32),
  DASHBOARD_ORIGIN: "http://localhost:3001",
  MAIL_FROM: "questify@example.com",
  GMAIL_SERVICE_ACCOUNT_KEY: JSON.stringify({
    type: "service_account",
    client_email: "mailer@example.iam.gserviceaccount.com",
    private_key: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n",
    token_uri: "https://oauth2.googleapis.com/token",
  }),
} as const;

export type ServerBundle = Readonly<{ file: string; remove: () => Promise<void> }>;

/** `src/server.ts` bundled as the image's build does (package.json `build`), in a folder of its own. */
export async function bundleServer(): Promise<ServerBundle> {
  const folder = await mkdtemp(join(tmpdir(), "questify-server-"));
  const file = join(folder, "server.cjs");
  await build({
    entryPoints: [join(API_ROOT, "src", "server.ts")],
    absWorkingDir: API_ROOT,
    bundle: true,
    platform: "node",
    target: "node22",
    format: "cjs",
    external: ["@node-rs/argon2", "sharp"],
    outfile: file,
    logLevel: "error",
  });
  return { file, remove: () => rm(folder, { recursive: true, force: true }) };
}

export type ServerProcess = Readonly<{
  origin: string;
  port: number;
  /** Everything it wrote so far, to standard output and standard error. */
  output: () => string;
  /** Undefined while it runs. */
  exitCode: () => number | null | undefined;
  stop: (signal: "SIGTERM" | "SIGKILL") => void;
  exited: Promise<number | null>;
}>;

/** A port nothing listens on now. */
async function freePort(): Promise<number> {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  server.close();
  await once(server, "close");
  return port;
}

/** Starts the bundled server as its own process, as production does, and waits until it answers. */
export async function startServerProcess(
  bundle: ServerBundle,
  settings: Readonly<Record<string, string>>,
): Promise<ServerProcess> {
  const port = await freePort();
  const child = spawn(process.execPath, [bundle.file], {
    env: {
      ...SETTINGS,
      PATH: process.env["PATH"] ?? "",
      NODE_PATH: join(API_ROOT, "node_modules"),
      PORT: String(port),
      ...settings,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  let code: number | null | undefined;
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding("utf8").on("data", (text: string) => {
      output += text;
    });
  }
  const exited = once(child, "exit").then(([exitCode]) => {
    code = exitCode as number | null;
    return code;
  });
  const origin = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + START_TIMEOUT_MS;
  for (;;) {
    const answer = await fetch(`${origin}/healthz`).catch(() => undefined);
    if (answer?.ok === true) break;
    if (code !== undefined || Date.now() > deadline) {
      child.kill("SIGKILL");
      throw new Error(`The server did not start:\n${output}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return {
    origin,
    port,
    output: () => output,
    exitCode: () => code,
    stop: (signal) => child.kill(signal),
    exited,
  };
}
