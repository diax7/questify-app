import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";
import { PACKED_SCRIPTS, STATIC_FILE_RULES } from "./src/lib/static-cache.ts";

/** The player build's packed scripts, if every script has one beside it: a build that was exported by hand has none. */
const playScripts = join(import.meta.dirname, "public", "play", "_expo", "static", "js", "web");
const playFiles = existsSync(playScripts) ? readdirSync(playScripts) : [];
const scripts = playFiles.filter((file) => file.endsWith(".js"));
const packed =
  scripts.length > 0 && scripts.every((file) => playFiles.includes(`${file}.br`))
    ? [{ ...PACKED_SCRIPTS, has: [...PACKED_SCRIPTS.has], headers: [...PACKED_SCRIPTS.headers] }]
    : [];

const config: NextConfig = {
  poweredByHeader: false,
  // A self-contained server for the Docker image (Dockerfile.web at the repository root); traced from the repository root because
  // the shared package and the fonts live outside apps/web.
  output: "standalone",
  outputFileTracingRoot: join(import.meta.dirname, "..", ".."),
  // No image optimiser on the server (and so no `sharp`): nothing needs resized images yet.
  images: { unoptimized: true },
  // Long-lived cache headers for the files of `public/` (the pages stay `no-store`, from the proxy).
  headers: async () => [
    ...STATIC_FILE_RULES.map((rule) => ({ ...rule, headers: [...rule.headers] })),
    ...packed.map(({ source, has, headers }) => ({ source, has, headers })),
  ],
  // The player web build (T-803 P3, FR-1816): `expo export` writes a single-page app into `public/play` (Dockerfile.web,
  // `pnpm build:play`). Its files are served as they are (hashed scripts, pictures, fonts: a path with a dot); every other
  // path under `/play` is a screen of the app and gets the one `index.html`. `/play/index.html` itself goes to `/play`, so
  // the page is only ever served through the proxy's headers (its own CSP, `no-store`).
  rewrites: async () => ({
    beforeFiles: packed.map(({ source, has, destination }) => ({ source, has, destination })),
    afterFiles: [
      { source: "/play", destination: "/play/index.html" },
      { source: "/play/:path([^.]*)", destination: "/play/index.html" },
    ],
    fallback: [],
  }),
  redirects: async () => [{ source: "/play/index.html", destination: "/play", permanent: false }],
  // The shared package ships TypeScript sources.
  transpilePackages: ["@questify/shared"],
  // Next's own type pass needs the TypeScript 5 JS API, which the repo's TypeScript 7 does not have. Types are
  // checked by `pnpm typecheck` (tsc 7) in CI instead (T-011 plan, M2).
  typescript: { ignoreBuildErrors: true },
  // `pnpm dev` only: a preview that runs for days keeps no cache on the disk. Tidying it up held every page for a minute at a time.
  experimental: { turbopackFileSystemCacheForDev: process.env["DEV_DISK_CACHE"] !== "off" },
};

export default config;
