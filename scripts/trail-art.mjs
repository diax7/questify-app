#!/usr/bin/env node
/**
 * Every picture of the product has one home, `apps/app/assets/trail`, and one name (`docs/design/LANTERN_TRAIL.md`).
 *
 *   node scripts/trail-art.mjs                    writes the typed lists and refreshes the web copies
 *   node scripts/trail-art.mjs --web <name> ...   also gives the web pages these pictures
 *   node scripts/trail-art.mjs --check            fails when a list or a copy is out of date
 *
 * The app loads a picture through `apps/app/src/art/registry.ts`; the web pages serve copies from `apps/web/public/art`
 * and know their names from `apps/web/src/lib/art-names.ts`. Both files are written here, never by hand.
 */
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, parse } from "node:path";
import { argv, exit, stderr, stdout } from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const SOURCE = join(ROOT, "apps/app/assets/trail");
export const COPIES = join(ROOT, "apps/web/public/art");
export const REGISTRY = join(ROOT, "apps/app/src/art/registry.ts");
export const NAMES = join(ROOT, "apps/web/src/lib/art-names.ts");

const pictures = (folder) =>
  readdirSync(folder)
    .filter((file) => /\.(?:webp|png)$/.test(file))
    .toSorted();
const nameOf = (file) => parse(file).name;
const key = (name) => (/^[a-z]+$/.test(name) ? name : `"${name}"`);

/** The app's list: the name of every picture and the file it stands for. */
export function registrySource() {
  const lines = pictures(SOURCE).map(
    (file) => `  ${key(nameOf(file))}: require("#assets/trail/${file}"),`,
  );
  return [
    "/** Written by `node scripts/trail-art.mjs` from `assets/trail`. What each picture means is in `meaning.ts`. */",
    'import type { ImageSourcePropType } from "react-native";',
    "",
    "export const ART = {",
    ...lines,
    "} as const satisfies Record<string, ImageSourcePropType>;",
    "",
    "export type ArtName = keyof typeof ART;",
    "",
  ].join("\n");
}

/** The web's list: the address of every picture its pages may show. */
export function namesSource() {
  const lines = pictures(COPIES).map((file) => `  ${key(nameOf(file))}: "/art/${file}",`);
  return [
    "/** Written by `node scripts/trail-art.mjs` from `public/art`, which holds copies of the app's pictures. */",
    "export const WEB_ART = {",
    ...lines,
    "} as const;",
    "",
    "export type WebArtName = keyof typeof WEB_ART;",
    "",
  ].join("\n");
}

const same = (a, b) => existsSync(b) && readFileSync(a).equals(readFileSync(b));

/** Everything that is out of date, in words. Empty when all is in step. */
export function problems() {
  const found = [];
  if (!existsSync(REGISTRY) || readFileSync(REGISTRY, "utf8") !== registrySource())
    found.push("apps/app/src/art/registry.ts does not list assets/trail");
  if (!existsSync(NAMES) || readFileSync(NAMES, "utf8") !== namesSource())
    found.push("apps/web/src/lib/art-names.ts does not list public/art");
  for (const file of pictures(COPIES))
    if (!same(join(COPIES, file), join(SOURCE, file)))
      found.push(`apps/web/public/art/${file} differs from the app's picture`);
  return found;
}

/** Red, green, blue and alpha of a picture; with `side`, drawn whole into a square like the app does. */
async function pixels(name, side) {
  const sharp = createRequire(join(ROOT, "apps/api/package.json"))("sharp");
  const picture = sharp(join(SOURCE, `${name}.webp`));
  if (side !== undefined)
    picture.resize({ width: side, height: side, fit: "contain", background: "#0000" });
  return picture.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

/**
 * How well the closed eyes of a pose lie on its open picture: the mean difference of colour (0 to 255) where the patch
 * fades out, because there it must be the same fur. A pose that was drawn again without new lids shows a high number.
 */
export async function lidsApart(pose, spot) {
  const { data, info } = await pixels(`lids-${pose}`);
  const side = Math.round(info.width / spot.width);
  const open = await pixels(`guide-${pose}`, side);
  const corner = Math.round(side * spot.y) * side + Math.round(side * spot.x);
  let count = 0;
  let apart = 0;
  for (let pixel = 0; pixel < data.length / 4; pixel++) {
    const alpha = data[pixel * 4 + 3];
    if (alpha < 8 || alpha > 120) continue;
    const under = corner + Math.floor(pixel / info.width) * side + (pixel % info.width);
    for (const channel of [0, 1, 2])
      apart += Math.abs(data[pixel * 4 + channel] - open.data[under * 4 + channel]);
    count += 3;
  }
  return { sameShape: Math.round(side * spot.height) === info.height, apart: apart / count };
}

function give(names) {
  const files = new Map(pictures(SOURCE).map((file) => [nameOf(file), file]));
  for (const name of names) {
    const file = files.get(name);
    if (file === undefined) throw new Error(`no picture called ${name} in assets/trail`);
    copyFileSync(join(SOURCE, file), join(COPIES, file));
  }
}

function main() {
  const wanted = argv.includes("--web") ? argv.slice(argv.indexOf("--web") + 1) : [];
  if (argv.includes("--check")) {
    const found = problems();
    for (const problem of found) stderr.write(`${problem}\n`);
    exit(found.length === 0 ? 0 : 1);
  }
  give([...pictures(COPIES).map(nameOf), ...wanted]);
  writeFileSync(REGISTRY, registrySource());
  writeFileSync(NAMES, namesSource());
  stdout.write(
    `${pictures(SOURCE).length} pictures, ${pictures(COPIES).length} of them on the web\n`,
  );
}

if (argv[1] === fileURLToPath(import.meta.url)) main();
