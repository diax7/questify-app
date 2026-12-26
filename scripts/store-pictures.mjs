#!/usr/bin/env node
/**
 * The pictures of both store pages, made from captures of the real app (`docs/store/screenshots-and-listing.md`).
 *
 *   node scripts/store-pictures.mjs <captures> <out>
 *
 * `<captures>/<en|ar>/<1-8>.png` are phone screens, 402 x 874 points at three pixels a point, taken with the margins of
 * an iPhone (59 points above, 34 below), so nothing stands under the round corners. Each language gets eight pictures for
 * the App Store in both sizes it asks for, eight for Google Play, the shorter ones for Google's shelves and its banner.
 * One evening runs through all eight: the sun sets from the first to the last, and every picture lights one more lantern
 * of the same garland. Arabic runs from right to left, as its store page does. Only the picture has a
 * direction, not the page around it, or the browser scrolls an Arabic one sideways.
 */
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { argv, exit, stderr, stdout } from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const { chromium } = createRequire(join(ROOT, "apps/web/package.json"))("@playwright/test");
const sharp = createRequire(join(ROOT, "apps/api/package.json"))("sharp");

const COUNT = 8;
const STORES = [
  { name: "app-store", width: 1320, height: 2868 },
  { name: "app-store-6.3", width: 1206, height: 2622 },
  { name: "google-play", width: 1080, height: 2340 },
  { name: "google-play-shelves", width: 1080, height: 1920 },
];
/** Where the words and the phone begin, for a width of 1320: a shorter picture has less air over the words. */
const LAYOUT = { tall: { words: 388, phone: 800 }, short: { words: 326, phone: 676 } };
/** The phone around a capture: its rim and the height that follows from the capture's own shape. */
const PHONE = { width: 1010, rim: 22, height: Math.round(((1010 - 44) * 874) / 402) + 44 };

/** The two lines above each phone, and the piece of the world that stands beside it. */
const SHOTS = [
  {
    en: ["Every event", "is an adventure"],
    ar: ["كل فعالية", "مغامرة"],
    art: "guide-wave",
    side: "end",
  },
  {
    en: ["Follow the trail,", "light the lanterns"],
    ar: ["اتبع الدرب", "وأضئ الفوانيس"],
    art: "post-lit",
    side: "start",
  },
  {
    en: ["Scan, answer, play,", "earn points"],
    ar: ["امسح وأجب والعب", "واكسب النقاط"],
    art: "quest-scan",
    side: "end",
  },
  {
    en: ["Quick games", "between the stands"],
    ar: ["ألعاب سريعة", "بين الأجنحة"],
    art: "guide-cheer",
    side: "start",
  },
  {
    en: ["Climb", "the live ranking"],
    ar: ["تقدّم في", "الترتيب المباشر"],
    art: "trophy",
    side: "end",
  },
  {
    en: ["Trade points", "for real prizes"],
    ar: ["استبدل نقاطك", "بجوائز حقيقية"],
    art: "treasure-open",
    side: "start",
  },
  {
    en: ["Your character grows", "with every event"],
    ar: ["شخصيتك تكبر", "مع كل فعالية"],
    art: "badge-summit",
    side: "end",
  },
  {
    en: ["Take the evening", "home with you"],
    ar: ["احتفظ بذكرى", "أمسيتك"],
    art: "guide-photo",
    side: "start",
  },
];

const address = (path) => pathToFileURL(path).href;
const art = (name) => address(join(ROOT, `apps/app/assets/trail/${name}.webp`));
const font = (name) => address(join(ROOT, `apps/web/src/fonts/${name}.woff2`));
const DESK = mkdtempSync(join(tmpdir(), "store-pictures-"));

const FONTS = `
  @font-face { font-family: Head; src: url(${font("fraunces")}); font-weight: 100 900; }
  @font-face { font-family: HeadAr; src: url(${font("nk")}); font-weight: 100 900; }`;

/** The sky of the evening, from afternoon to night: colour at the top, colour at the horizon, colour of the words. */
const SKY = [
  ["#FBE7C6", "#F6CF9A", "#382613"],
  ["#F9DDB5", "#F2BE83", "#382613"],
  ["#F3C695", "#E7A268", "#382613"],
  ["#D99A6C", "#C77448", "#2B1A0C"],
  ["#94573F", "#BF7244", "#FFF3DC"],
  ["#4C4A38", "#8A5A38", "#FFF3DC"],
  ["#17352D", "#3A4430", "#FFF3DC"],
  ["#07170F", "#12281C", "#FFF3DC"],
];
const NIGHT = [0, 0, 0.1, 0.35, 0.65, 0.88, 1, 1];
/** How many of the four lanterns above each picture burn. */
const LIT = [1, 1, 2, 2, 3, 3, 4, 4];

/** How far the rope hangs at this part of a picture, 0 to 1 from edge to edge. */
const dip = (x) => 58 + 84 * Math.sin(Math.PI * x) ** 2;

/** A rope that hangs from edge to edge of every picture and goes on in the next, with four lanterns a picture. */
function garland(index, unit) {
  const points = Array.from(
    { length: 41 },
    (_, at) => `${((at / 40) * 1320).toFixed(1)},${dip(at / 40).toFixed(1)}`,
  );
  const lanterns = [0.14, 0.38, 0.62, 0.86].map((x, at) => {
    const lit = at < LIT[index];
    const size = 118;
    return `<div class="lantern" style="left:${x * 1320 * unit}px;top:${(dip(x) - 8) * unit}px;width:${size * unit}px">
      ${lit ? '<i class="glow"></i>' : ""}<img src="${lit ? art("lantern-lit") : art("lantern-unlit")}"></div>`;
  });
  return `<svg class="rope" viewBox="0 0 1320 200" width="${1320 * unit}" height="${200 * unit}">
    <polyline points="${points.join(" ")}" fill="none" stroke="#6B4322" stroke-width="7"/></svg>${lanterns.join("")}`;
}

/** The town out of focus, once by day and once by night; a browser would blur it again for every picture. */
const blurred = async (name) => {
  const path = join(DESK, `${name}.jpg`);
  await sharp(join(ROOT, `apps/app/assets/trail/${name}.webp`))
    .resize(1800, 900)
    .blur(5)
    .modulate({ saturation: 1.05 })
    .jpeg({ quality: 88 })
    .toFile(path);
  return address(path);
};
const TOWN = { day: await blurred("town-day"), night: await blurred("town-night") };

function page({ index, language, width, height, capture }) {
  const unit = width / 1320;
  const layout = height / width > 2 ? LAYOUT.tall : LAYOUT.short;
  const shot = SHOTS[index];
  const rtl = language === "ar";
  const [top, horizon, ink] = SKY[index];
  const [, before] = SKY[Math.max(0, index - 1)];
  const [, after] = SKY[Math.min(COUNT - 1, index + 1)];
  // The town is drawn once and mirrored once, so the eight pictures stand side by side without a seam.
  const place = rtl ? COUNT - 1 - index : index;
  const band = Math.round(height * 0.62);
  const town = band * 2;
  const from = place * width;
  const strip = [0, 1]
    .map((next) => Math.floor(from / town) + next)
    .map(
      (at) =>
        `<div class="half ${at % 2 === 1 ? "flip" : ""}" style="left:${at * town - from}px;width:${town}px"></div>`,
    )
    .join("");
  const side = (shot.side === "end") !== rtl ? "right" : "left";
  const tall = shot.art.startsWith("guide") ? 600 : shot.art === "post-lit" ? 760 : 400;
  const heading = shot[language];
  return `<!doctype html><html lang="${language}"><meta charset="utf-8"><style>${FONTS}
  * { box-sizing: border-box; margin: 0 }
  main { width: ${width}px; height: ${height}px; overflow: hidden; position: relative; background: linear-gradient(${top}, ${horizon} 62%); }
  .town { position: absolute; bottom: 0; left: 0; right: 0; height: ${band}px;
    -webkit-mask-image: linear-gradient(transparent, #000 46%); }
  .half { position: absolute; bottom: 0; height: 100%; background-size: 100% 100%; background-image: url(${TOWN.day}); }
  .half.flip { transform: scaleX(-1); }
  .night .half { background-image: url(${TOWN.night}); }
  .dusk { position: absolute; inset: 0; background: linear-gradient(to ${rtl ? "left" : "right"}, ${before}55, transparent 40% 60%, ${after}55); mix-blend-mode: multiply; }
  .rope, .lantern { position: absolute; left: 0; top: 0 }
  .lantern { transform: translateX(-50%) } .lantern img { width: 100%; position: relative; display: block }
  .glow { position: absolute; inset: -70% -110% -40%; background: radial-gradient(closest-side, #FFC65Acc, #FFB84733 55%, transparent) }
  h1 { position: absolute; top: ${layout.words * unit}px; inset-inline: ${40 * unit}px; text-align: center; color: ${ink};
    font: ${rtl ? 700 : 640} ${(rtl ? 124 : 122) * unit}px/${rtl ? 1.32 : 1.08} Head, HeadAr; letter-spacing: ${rtl ? 0 : -0.022}em; }
  .phone { position: absolute; left: 50%; top: ${layout.phone * unit}px; width: ${PHONE.width * unit}px; height: ${PHONE.height * unit}px; transform: translateX(-50%); border-radius: ${150 * unit}px;
    padding: ${PHONE.rim * unit}px; background: linear-gradient(135deg, #3b332b, #14110e 30% 70%, #3b332b);
    box-shadow: 0 0 0 ${3 * unit}px #6f6150, 0 ${60 * unit}px ${120 * unit}px #1a0f0688, 0 ${12 * unit}px ${30 * unit}px #1a0f0666; }
  .screen { width: 100%; height: 100%; border-radius: ${130 * unit}px; overflow: hidden; background: #FBF2DF }
  .screen img { width: 100%; display: block }
  .eye { position: absolute; top: ${52 * unit}px; left: 50%; width: ${300 * unit}px; height: ${86 * unit}px; margin-left: ${-150 * unit}px; border-radius: ${43 * unit}px; background: #000 }
  .art { position: absolute; bottom: ${(tall >= 600 ? 24 : 90) * unit}px; ${side}: ${(tall >= 600 ? -44 : 4) * unit}px; height: ${tall * unit}px; filter: drop-shadow(0 ${16 * unit}px ${20 * unit}px #1a0f0699) }
  </style><main dir="${rtl ? "rtl" : "ltr"}">
  <div class="town">${strip}</div><div class="town night" style="opacity:${NIGHT[index]}">${strip}</div><div class="dusk"></div>
  ${garland(index, unit)}
  <h1>${heading.map((line) => `<div>${line}</div>`).join("")}</h1>
  <div class="phone"><div class="screen"><img src="${capture}"></div><i class="eye"></i></div>
  <img class="art" src="${art(shot.art)}">
  </main></html>`;
}

function banner(language) {
  const rtl = language === "ar";
  const line = SHOTS[0][language].join(" ");
  return `<!doctype html><html lang="${language}"><meta charset="utf-8"><style>${FONTS}
  * { box-sizing: border-box; margin: 0 }
  main { width: 1024px; height: 500px; overflow: hidden; position: relative; background: #07170f }
  .town { position: absolute; left: -38px; top: -26px; width: 1100px }
  .shade { position: absolute; inset: 0; background: radial-gradient(60% 46% at 50% 17%, #03100bb0, transparent) }
  div.name { position: absolute; top: 34px; width: 100%; text-align: center; direction: ltr; color: #FFE7AE; font: 680 92px/1 Head; letter-spacing: -0.04em; text-shadow: 0 3px 18px #000a }
  p { position: absolute; top: 134px; width: 100%; text-align: center; color: #FFF3DC; font: 560 34px/1.3 Head, HeadAr; text-shadow: 0 2px 10px #000c }
  </style><main dir="${rtl ? "rtl" : "ltr"}"><img class="town" src="${art("town-night")}"><div class="shade"></div><div class="name">Questify</div><p>${line}</p></main></html>`;
}

const [, , captures, out] = argv;
if (captures === undefined || out === undefined) {
  stderr.write("node scripts/store-pictures.mjs <captures> <out>\n");
  exit(1);
}
const jobs = ["en", "ar"].flatMap((language) => [
  ...STORES.flatMap(({ name, width, height }) =>
    Array.from({ length: COUNT }, (_, index) => ({
      file: join(captures, language, `${index + 1}.png`),
      path: join(out, name, language, `${index + 1}.png`),
      size: { width, height },
      draw: (capture) => page({ index, language, width, height, capture }),
    })).filter(({ file }) => existsSync(file)),
  ),
  {
    path: join(out, "google-play", `banner-${language}.png`),
    size: { width: 1024, height: 500 },
    draw: () => banner(language),
  },
]);
for (const { path } of jobs) mkdirSync(dirname(path), { recursive: true });

const made = jobs.length;
const browser = await chromium.launch();
/** One tab makes one picture after the other; three tabs share the list. */
async function work(number) {
  const tab = await browser.newPage();
  const sheet = join(DESK, `${number}.html`);
  for (let job = jobs.shift(); job !== undefined; job = jobs.shift()) {
    writeFileSync(sheet, job.draw(job.file && address(resolve(job.file))));
    await tab.setViewportSize(job.size);
    await tab.goto(address(sheet), { waitUntil: "load" });
    await tab.evaluate(() => document.fonts.ready);
    await tab.screenshot({ path: job.path, type: "png" });
  }
}
await Promise.all([1, 2, 3].map(work));
await browser.close();
rmSync(DESK, { recursive: true });
stdout.write(`${made} pictures in ${out}\n`);
