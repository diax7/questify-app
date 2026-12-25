#!/usr/bin/env node
/**
 * Every icon of the product comes from the four layers in `docs/design/brand` (ADR-857), so the phone, the browser and the
 * pages always show the same lantern.
 *
 *   node scripts/app-icons.mjs            writes all icons
 *   node scripts/app-icons.mjs --check    fails when an icon has the wrong size, or a layer the wrong transparency
 */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { argv, exit, stderr, stdout } from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LAYERS = join(ROOT, "docs/design/brand");
const APP = "apps/app/assets/brand";
const WEB = "apps/web/public/brand";
const sharp = createRequire(join(ROOT, "apps/api/package.json"))("sharp");

const SIZE = 1024;
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** What each file must be. `clear` is a picture with see-through corners; the stores refuse one for the main icon. */
export const ICONS = [
  { file: `${APP}/icon.png`, size: 1024, clear: false },
  { file: `${APP}/icon-dark.png`, size: 1024, clear: true },
  { file: `${APP}/icon-tinted.png`, size: 1024, clear: false },
  { file: `${APP}/adaptive-foreground.png`, size: 1024, clear: true },
  { file: `${APP}/adaptive-background.png`, size: 1024, clear: false },
  { file: `${APP}/adaptive-monochrome.png`, size: 1024, clear: true },
  { file: `${APP}/notification-icon.png`, size: 96, clear: true },
  { file: `${APP}/splash.png`, size: 1024, clear: true },
  { file: "apps/app/assets/trail/mark.png", size: 192, clear: true },
  { file: "apps/web/public/art/mark.png", size: 192, clear: true },
  { file: `${WEB}/apple-touch-icon.png`, size: 180, clear: false },
  { file: `${WEB}/icon-192.png`, size: 192, clear: true },
  { file: "docs/store/play-icon.png", size: 512, clear: false },
];
export const FAVICON = "apps/web/public/favicon.ico";
const FAVICON_SIZES = [16, 32, 48];

const svg = (size, body) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${body}</svg>`,
  );
const layer = (name, width, height) =>
  sharp(join(LAYERS, `${name}.webp`))
    .resize({ width, height, fit: "fill" })
    .png()
    .toBuffer();

/** The warm light the lantern throws on whatever is behind it. */
const glow = (size, x, y, radius, strength) =>
  svg(
    size,
    `<defs><radialGradient id="g"><stop offset="0" stop-color="#FFD27A" stop-opacity="${strength}"/>` +
      `<stop offset="0.45" stop-color="#F2A93B" stop-opacity="${strength * 0.38}"/>` +
      `<stop offset="1" stop-color="#F2A93B" stop-opacity="0"/></radialGradient></defs>` +
      `<circle cx="${x}" cy="${y}" r="${radius}" fill="url(#g)"/>`,
  );

const windowAt = (x, width, crown) =>
  `M${x} 322V${crown + 34}Q${x} ${crown + 14} ${x + width / 2} ${crown}Q${x + width} ${crown + 14} ${x + width} ${crown + 34}V322Z`;

/** The lantern as one flat shape, for the places where a phone colours the icon itself. */
const glyph = (size, height) => {
  const scale = height / 390;
  const left = (size - 240 * scale) / 2;
  const top = (size - height) / 2;
  return svg(
    size,
    `<g transform="translate(${left} ${top}) scale(${scale})" fill="#fff" fill-rule="evenodd">` +
      `<path d="M120 0a50 50 0 1 1 0 100a50 50 0 1 1 0 -100ZM120 21a29 29 0 1 0 0 58a29 29 0 1 0 0 -58Z"/>` +
      `<path d="M100 92h40v18q46 12 66 52h8q10 0 10 10v14q0 10 -10 10h-188q-10 0 -10 -10v-14q0 -10 10 -10h8q20 -40 66 -52Z"/>` +
      `<path d="M30 208h180v132h-180Z ${windowAt(84, 72, 224)} ${windowAt(43, 27, 240)} ${windowAt(170, 27, 240)}"/>` +
      `<path d="M18 352h204q8 0 8 8v10q0 6 -5 10l-9 7q-4 3 -9 3h-174q-5 0 -9 -3l-9 -7q-5 -4 -5 -10v-10q0 -8 8 -8Z"/></g>`,
  );
};

/** The arch over the lantern, on a canvas whose visible part is `share` of its side (Android moves the rest). */
async function arch(size, share) {
  const side = Math.round(size * share);
  const offset = Math.round((size - side) / 2);
  const picture = await layer("arch", side, side);
  if (offset === 0) return [{ input: picture, left: 0, top: 0 }];
  // The feet of the arch go on to the edge, so nothing ends in the air when the launcher shifts the layer.
  const foot = await sharp(picture)
    .extract({ left: 0, top: side - 6, width: side, height: 4 })
    .resize(side, size - offset - side + 4, { fit: "fill" })
    .png()
    .toBuffer();
  return [
    { input: picture, left: offset, top: offset },
    { input: foot, left: offset, top: offset + side - 4 },
  ];
}

async function lantern(size, height, centreY) {
  const tall = Math.round(size * height);
  const wide = Math.round((tall * 978) / 1638);
  return {
    input: await layer("lantern", wide, tall),
    left: Math.round((size - wide) / 2),
    top: Math.round(size * centreY - tall / 2),
  };
}

const canvas = (size, background = CLEAR) =>
  sharp({ create: { width: size, height: size, channels: 4, background } });
const png = (image) => image.png({ compressionLevel: 9 }).toBuffer();
/** For the small ones people download with a page: 256 well-chosen colours, a third of the weight. */
const light = (picture) =>
  sharp(picture).png({ palette: true, quality: 100, effort: 10, dither: 0.9 }).toBuffer();

/** Ground, light, arch, lantern: the icon as a full square. */
async function square(size, { ground = true, strength = 0.62 } = {}) {
  const base = ground ? sharp(await layer("ground", size, size)) : canvas(size);
  return png(
    base.composite([
      { input: glow(size, size / 2, size * 0.6, size * 0.5, strength) },
      ...(await arch(size, 1)),
      await lantern(size, 0.68, 0.56),
    ]),
  );
}

const flat = (picture) => png(sharp(picture).flatten({ background: "#0B1F1A" }).removeAlpha());
const cut = async (picture, size, body) =>
  png(sharp(picture).composite([{ input: svg(size, body), blend: "dest-in" }]));

/** The round mark beside the name: the same picture in a gold ring. */
async function mark(size) {
  const big = 768;
  const inner = await png(
    sharp(await layer("ground", big, big)).composite([
      { input: glow(big, big / 2, big * 0.58, big * 0.48, 0.7) },
      await lantern(big, 0.72, 0.5),
    ]),
  );
  const round = await cut(inner, big, `<circle cx="384" cy="384" r="372" fill="#fff"/>`);
  const ring = svg(
    big,
    `<defs><linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FBE3A6"/><stop offset="0.45" stop-color="#C98A2B"/>` +
      `<stop offset="1" stop-color="#8A5515"/></linearGradient></defs><circle cx="384" cy="384" r="356" fill="none" stroke="url(#r)" stroke-width="44"/>`,
  );
  const whole = await png(sharp(round).composite([{ input: ring }]));
  return png(sharp(whole).resize(size, size, { kernel: "lanczos3" }));
}

/** A browser tab is 16 pixels: only the flat lantern, in gold on green, survives there. */
async function tab(size) {
  const big = 512;
  const gold = await sharp(glyph(big, big * 0.8))
    .png()
    .toBuffer();
  const shape = await png(
    canvas(big, { r: 246, g: 190, b: 84, alpha: 1 }).composite([{ input: gold, blend: "dest-in" }]),
  );
  const plate = svg(big, `<rect width="${big}" height="${big}" rx="112" fill="#164D41"/>`);
  const whole = await png(canvas(big).composite([{ input: plate }, { input: shape }]));
  return png(sharp(whole).resize(size, size, { kernel: "lanczos3" }));
}

/** An .ico file is a short table followed by the pictures. */
function ico(sizes) {
  const head = Buffer.alloc(6 + sizes.length * 16);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach(({ size, data }, index) => {
    const at = 6 + index * 16;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(data.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...sizes.map((picture) => picture.data)]);
}

async function pictures() {
  const whole = await square(SIZE);
  const night = await square(SIZE, { ground: false, strength: 0.5 });
  const visible = 72 / 108; // the part of an Android layer a launcher shows
  const rounded = async (size) =>
    cut(
      await png(sharp(whole).resize(size, size, { kernel: "lanczos3" })),
      size,
      `<rect width="${size}" height="${size}" rx="${size * 0.22}" fill="#fff"/>`,
    );
  const small = async (size) => flat(await png(sharp(whole).resize(size, size)));
  const back = await png(
    sharp(await layer("ground", SIZE, SIZE)).composite([
      { input: glow(SIZE, SIZE / 2, SIZE * 0.55, SIZE * 0.36, 0.62) },
      ...(await arch(SIZE, visible)),
    ]),
  );
  const stage = await png(
    canvas(SIZE).composite([
      { input: glow(SIZE, SIZE / 2, SIZE * 0.56, SIZE * 0.48, 0.55) },
      await lantern(SIZE, 0.84, 0.5),
    ]),
  );
  const round = await light(await mark(192));
  return new Map([
    [`${APP}/icon.png`, await flat(whole)],
    [`${APP}/icon-dark.png`, night],
    [
      `${APP}/icon-tinted.png`,
      await png(
        sharp(await flat(night))
          .grayscale()
          .linear(1.18, -14)
          .toColourspace("srgb"),
      ),
    ],
    [
      `${APP}/adaptive-foreground.png`,
      await png(canvas(SIZE).composite([await lantern(SIZE, 0.45, 0.54)])),
    ],
    [`${APP}/adaptive-background.png`, await flat(back)],
    [`${APP}/adaptive-monochrome.png`, await png(sharp(glyph(SIZE, SIZE * 0.42)))],
    [`${APP}/notification-icon.png`, await png(sharp(glyph(96, 84)))],
    [`${APP}/splash.png`, stage],
    ["apps/app/assets/trail/mark.png", round],
    ["apps/web/public/art/mark.png", round],
    [`${WEB}/apple-touch-icon.png`, await small(180)],
    [`${WEB}/icon-192.png`, await light(await rounded(192))],
    ["docs/store/play-icon.png", await small(512)],
  ]);
}

/** The icons that are not what the stores and browsers expect. */
export async function problems(root = ROOT) {
  const found = [];
  for (const { file, size, clear } of ICONS) {
    const { width, height, hasAlpha } = await sharp(readFileSync(join(root, file))).metadata();
    if (width !== size || height !== size)
      found.push(`${file} is ${width}x${height}, not ${size}x${size}`);
    if (clear !== Boolean(hasAlpha))
      found.push(`${file} ${clear ? "needs" : "must not have"} transparency`);
  }
  return found;
}

async function write() {
  const made = await pictures();
  for (const [file, data] of made) writeFileSync(join(ROOT, file), data);
  const tabs = await Promise.all(
    FAVICON_SIZES.map(async (size) => ({ size, data: await tab(size) })),
  );
  writeFileSync(join(ROOT, FAVICON), ico(tabs));
  stdout.write(`${made.size + 1} icons\n`);
}

if (argv[1] !== undefined && import.meta.url === pathToFileURL(argv[1]).href) {
  if (!argv.includes("--check")) await write();
  const found = await problems();
  if (found.length > 0) {
    stderr.write(`${found.join("\n")}\n`);
    exit(1);
  }
}
