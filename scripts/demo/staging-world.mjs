// Bundles the demo world's maker for staging (apps/api/test/expedition/staging.ts) into one file, to run inside the API
// container: node scripts/demo/staging-world.mjs <output.mjs>. The file reads its pictures and word lists from the places
// they have in this repository, seen from apps/api/test/load-bundle.
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";

const api = join(import.meta.dirname, "../../apps/api");
const output = resolve(process.argv[2] ?? join(api, "test/load-bundle/staging-world.mjs"));
const REQUIRE =
  'import { createRequire as questifyRequire } from "node:module"; const require = questifyRequire(import.meta.url);';
execFileSync(
  join(api, "node_modules/.bin/esbuild"),
  [
    "test/expedition/staging.ts",
    "--bundle",
    "--minify",
    "--platform=node",
    "--target=node22",
    "--format=esm",
    "--external:@node-rs/argon2",
    "--external:sharp",
    `--banner:js=${REQUIRE}`,
    `--outfile=${output}`,
  ],
  { cwd: api, stdio: "inherit" },
);
