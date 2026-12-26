#!/usr/bin/env node
/**
 * The pictures only the public site needs, made from the product's own (`docs/design/LANTERN_TRAIL.md`): the town in the
 * size of a phone and of a window, because it is the first thing a guest loads in a full hall, each event cover twice:
 * small for a list, and as JPEG for a shared link, because a chat app does not read every format, and the pictures that
 * stand beside words in the size they have there.
 *
 *   node scripts/site-pictures.mjs
 *
 * They go to `apps/web/public/site`; the pages know them from `apps/web/src/lib/site-pictures.ts`.
 */
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join, parse } from "node:path";
import { stdout } from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SOURCE = join(ROOT, "apps/app/assets/trail");
const OUT = join(ROOT, "apps/web/public/site");
const sharp = createRequire(join(ROOT, "apps/api/package.json"))("sharp");

/** The town by day is seen for a moment only, under the night that falls over it, so it may be small. */
const TOWN = [
  { name: "town-night", width: 1600, quality: 76 },
  { name: "town-tall-night", width: 860, quality: 74 },
  { name: "town-day", width: 800, quality: 60 },
  { name: "town-tall", width: 430, quality: 60 },
];
const TILE = { width: 640, height: 360, fit: "cover" };
/** 48 points at most, on a screen with three pixels to a point. */
const BESIDE_WORDS = { width: 144, height: 144, fit: "inside" };
/** The shape every chat app shows a link's picture in. */
const SHARED = { width: 1200, height: 630, fit: "cover" };

const source = (name) => sharp(join(SOURCE, `${name}.webp`));
const covers = readdirSync(SOURCE)
  .filter((file) => file.startsWith("cover-"))
  .map((file) => parse(file).name);
/** `SMALL` in `site-pictures.ts` has the same names. */
const small = [
  "calendar",
  "coin-classic",
  "coin-crown",
  "coin-gem",
  "coin-leaf",
  "coin-star",
  "help-app",
  "help-prize",
  "help-problem",
  "help-question",
  "help-report",
  "lantern-lit",
  "lantern-unlit",
  "phone",
  "quest-challenge",
  "quest-code",
  "quest-game",
  "quest-location",
  "quest-meet",
  "quest-passport",
  "quest-quiz",
  "quest-scan",
  "quest-share",
  "quest-submission",
  "quest-survey",
  "quest-vote",
  "tab-map",
  "tab-quests",
];

mkdirSync(OUT, { recursive: true });
await Promise.all([
  ...TOWN.map(({ name, width, quality }) =>
    source(name)
      .resize({ width })
      .webp({ quality, effort: 6 })
      .toFile(join(OUT, `${name}.webp`)),
  ),
  ...small.map((name) =>
    source(name)
      .resize(BESIDE_WORDS)
      .webp({ quality: 80, effort: 6 })
      .toFile(join(OUT, `small-${name}.webp`)),
  ),
  ...covers.flatMap((name) => [
    source(name)
      .resize(TILE)
      .webp({ quality: 74, effort: 6 })
      .toFile(join(OUT, `${name}.webp`)),
    source(name)
      .resize(SHARED)
      .jpeg({ quality: 78, mozjpeg: true })
      .toFile(join(OUT, `${name}.jpg`)),
  ]),
]);
for (const file of readdirSync(OUT).toSorted())
  stdout.write(`${file} ${Math.round(statSync(join(OUT, file)).size / 1024)} KB\n`);
