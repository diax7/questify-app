// Local review only. Supply TEST_DATABASE_URL for a disposable PostgreSQL instance.
// As with e2e, keep the bundle two levels below apps/api so migrations resolve.
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const api = join(import.meta.dirname, "../apps/api");
const output = "test/load-bundle/expedition.mjs";
execFileSync(
  "pnpm",
  [
    "exec",
    "esbuild",
    "test/expedition.ts",
    "--bundle",
    "--platform=node",
    "--target=node22",
    "--format=esm",
    "--external:pg",
    "--external:fastify",
    "--external:@node-rs/argon2",
    "--external:zod",
    "--external:sharp",
    "--outfile=" + output,
  ],
  { cwd: api, stdio: "inherit" },
);
await import(pathToFileURL(join(api, output)).href);
