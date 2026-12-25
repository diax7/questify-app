#!/usr/bin/env node
/**
 * The public site shows the product itself (console-public (c)): parts of the player app's own screens, a quest an
 * organizer writes beside what a player sees of it, both in both languages, and as the picture of a shared link the first
 * page's own town at night. Run it again when one of them looks different.
 *
 *   node scripts/site-screens.mjs --app http://localhost:3302 --player <state file> \
 *     --web http://localhost:3301 --owner <state file> --event <id> --code <join code> --organizer <id> \
 *     [--only app|dashboard|share] [--lang ar|en]
 *
 * The addresses are a preview's with demo data. A state file is a saved sign-in of Playwright: a demo player in the middle
 * of the event, and its organizer. The pictures go to `apps/web/public/site`; the pages know them from
 * `apps/web/src/lib/site-pictures.ts`.
 */
import { statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { exit, stderr, stdout } from "node:process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, "apps/web/public/site");
const sharp = createRequire(join(ROOT, "apps/api/package.json"))("sharp");
const { chromium } = createRequire(join(ROOT, "apps/web/package.json"))("@playwright/test");

const { values } = parseArgs({
  options: Object.fromEntries(
    ["app", "player", "web", "owner", "event", "code", "organizer", "only", "lang"].map((name) => [
      name,
      { type: "string" },
    ]),
  ),
});
const { app, player, web, owner, event, code, organizer, only, lang: chosen } = values;
if ([app, player, web, owner, event, code, organizer].includes(undefined)) {
  stderr.write("Usage: see the top of scripts/site-screens.mjs\n");
  exit(1);
}

const LOCALES = { ar: "ar-SA", en: "en-US" };
/** The button right before or after something, in the order of the page. */
const nextButton = (place, way) =>
  place.locator(`xpath=${way}::*[self::button or @role="button"][1]`);
const start = (page) => page.getByRole("button", { name: /^(Start|ابدأ): / });
const tabs = (page) => page.getByRole("tablist");
const topOf = async (place) => (await place.boundingBox()).y;
/**
 * The app beside "Scan", "Play" and "Win" on the first page: its page, the line where the picture begins, and what has to
 * be whole in it. The gate that opens with the event's name; the lit stop and the next one; the prize that waits.
 */
const SCREENS = {
  door: {
    path: `/join/${code}`,
    stranger: true,
    begin: () => 0,
    whole: (page) => [page.getByRole("heading", { level: 1 }).first()],
  },
  trail: {
    path: `/event/${event}/quests`,
    begin: async (page) => (await topOf(nextButton(start(page), "preceding"))) - ROOM,
    whole: (page) => [nextButton(start(page), "preceding"), start(page)],
  },
  prize: {
    path: `/event/${event}/rewards`,
    begin: async (page) => (await topOf(tabs(page))) + (await tabs(page).boundingBox()).height + 4,
    whole: (page) => [nextButton(tabs(page), "following")],
  },
};
/** Each picture has the shape of the first page's phone. The app is as wide as the phone where nothing is cut. */
const PHONE = { width: 585, height: 732 };
const WIDTHS = [390, 402, 412, 375, 360, 430];
/** So much stays free around what has to be whole. */
const ROOM = 12;
const WINDOW = { width: 1280, height: 720 };
/** A piece of a quest's panel, as narrow as its form and the phone beside it stay whole. It ends under that phone's button. */
const PANEL = { width: 576, height: 400 };
const ON_THE_PHONE = /^(Scan the code|امسح الرمز)/;
/** The shape every chat app shows a link's picture in. */
const SHARED = { width: 1200, height: 630 };

/** What the app says while a page loads, and on the button that closes what lies over one. */
const LOADING = { ar: "جارٍ التحميل…", en: "Loading…" };
const CLOSE = { ar: "إغلاق", en: "Close" };

/** Every picture of a page is there, nothing says that it is loading, and nothing moves any more. */
async function still(page, lang, wait) {
  await page.waitForTimeout(wait);
  await page.waitForFunction(
    (loading) =>
      document.querySelector(`[role="progressbar"][aria-label="${loading}"]`) === null &&
      !document.body.innerText.includes(loading) &&
      [...document.images].every((image) => image.complete),
    LOADING[lang],
  );
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

/** Closes what the app lays over its page by itself, an open vote or a badge that was won, until nothing more comes. */
async function closeSheets(page, lang) {
  const close = page.getByRole("button", { name: CLOSE[lang], exact: true });
  const sheet = page.locator('[role="dialog"], [aria-modal="true"]');
  for (let turn = 0, quiet = 0; turn < 8 && quiet < 2; turn += 1) {
    if ((await close.count()) > 0) await close.last().click();
    else if ((await sheet.count()) > 0) await page.keyboard.press("Escape");
    else quiet += 1;
    await page.waitForTimeout(1500);
  }
}

/** One visitor with one window. */
async function visit(browser, { state, size, scale, lang }) {
  const context = await browser.newContext({
    viewport: size,
    deviceScaleFactor: scale,
    locale: LOCALES[lang],
    reducedMotion: "reduce",
    bypassCSP: true,
    ...(state === undefined ? {} : { storageState: state }),
  });
  // The app keeps its language here and starts itself again to change it: a first visit begins in the right one.
  await context.addInitScript((language) => {
    localStorage.setItem("questify.language", language);
    localStorage.setItem("questify.web.language", language);
  }, lang);
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  return page;
}

/** A preview loads its pages again when somebody works on them: a picture that this has spoilt is taken once more. */
async function photograph(page, { address, lang, wait, style, ready }, tries = 4) {
  try {
    await page.goto(address, { waitUntil: "load" });
    await page.addStyleTag({ content: `nextjs-portal { display: none; } ${style ?? ""}` });
    await ready?.(page);
    await still(page, lang, wait);
    if (address.startsWith(app)) await closeSheets(page, lang);
    return sharp(await page.screenshot());
  } catch (error) {
    if (tries === 1) throw error;
    await page.waitForTimeout(5000);
    return photograph(page, { address, lang, wait, style, ready }, tries - 1);
  }
}

/** From where to where each line of text and each button on the screen goes, in height. */
const linesOf = (page) =>
  page.evaluate(() => {
    const boxes = [...document.querySelectorAll('button, [role="button"], [role="tab"]')].map(
      (button) => button.getBoundingClientRect(),
    );
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (words.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(words.currentNode);
      // The box of a line has room over and under its letters.
      for (const { top, bottom, height, width } of range.getClientRects()) {
        boxes.push({ top: top + height / 5, bottom: bottom - height / 5, width });
      }
    }
    return boxes.filter(({ width }) => width > 1).map(({ top, bottom }) => ({ top, bottom }));
  });

/** Where a picture of this height begins: what it is about is whole, and neither edge cuts a line or a button. */
async function beginOf(page, { begin, whole }, height) {
  const lines = await linesOf(page);
  const boxes = await Promise.all(whole(page).map((place) => place.boundingBox()));
  const cuts = (edge) => lines.some(({ top, bottom }) => top - 2 < edge && edge < bottom + 2);
  const holds = (top) =>
    boxes.every((box) => box.y >= top + ROOM && box.y + box.height <= top + height - ROOM);
  const from = Math.round(await begin(page));
  return [0, 1, 2, 3, 4, 5, 6, 7, 8]
    .map((step) => from + step)
    .find((top) => holds(top) && !cuts(top) && !cuts(top + height));
}

/** The player's sign-in is renewed on the way, so the next visit begins with what the last one left. */
let playing = player;

/** One phone of the first page, from the first width of the app that shows its part whole. */
async function phone(browser, lang, name, widths = WIDTHS) {
  const [width, ...others] = widths;
  if (width === undefined) throw new Error(`No phone shows its part of "${name}" (${lang}) whole.`);
  const { path, stranger, ...part } = SCREENS[name];
  const scale = PHONE.width / width;
  const state = stranger ? undefined : playing;
  const page = await visit(browser, { state, size: { width, height: 844 }, scale, lang });
  const picture = await photograph(page, {
    address: `${app}${path}`,
    lang,
    wait: 5000,
    ready: () => Promise.all(part.whole(page).map((place) => place.waitFor())),
  });
  const top = await beginOf(page, part, PHONE.height / scale);
  if (!stranger) playing = await page.context().storageState();
  await page.context().close();
  if (top === undefined) return phone(browser, lang, name, others);
  await picture
    .extract({ left: 0, top: Math.round(top * scale), ...PHONE })
    .webp({ quality: 74, effort: 6 })
    .toFile(join(OUT, `app-${name}-${lang}.webp`));
}

const JOBS = {
  app: async (browser, lang) => {
    for (const name of Object.keys(SCREENS)) await phone(browser, lang, name);
  },
  // One quest as its organizer writes it, beside what a player sees of it.
  dashboard: async (browser, lang) => {
    const scale = 1.75;
    const page = await visit(browser, { state: owner, size: WINDOW, scale, lang });
    const place = `organizers/${organizer}/events/${event}`;
    const { categories } = await (await page.request.get(`${web}/v1/${place}/quests`)).json();
    const seen = page.frameLocator("dialog[open] iframe");
    const button = seen.getByRole("button", { name: ON_THE_PHONE }).first();
    const picture = await photograph(page, {
      address: `${web}/${lang}/${place}/quests?edit=${categories[0].quests[0].id}`,
      lang,
      wait: 4000,
      style: `dialog[open] { inline-size: ${PANEL.width}px !important; border: 0 !important; }`,
      ready: () => button.waitFor(),
    });
    const { x } = await page.locator("dialog[open]").boundingBox();
    const { y, height } = await button.boundingBox();
    await picture
      .extract({
        left: Math.round(x * scale),
        top: Math.round((y + height + 6 - PANEL.height) * scale),
        width: Math.round(PANEL.width * scale),
        height: Math.round(PANEL.height * scale),
      })
      .webp({ quality: 74, effort: 6 })
      .toFile(join(OUT, `dashboard-${lang}.webp`));
    await page.context().close();
  },
  // The first page without what only a visitor needs: the town, the name, the promise and the fennec.
  share: async (browser, lang) => {
    const page = await visit(browser, { size: SHARED, scale: 1, lang });
    const style = `
      main form, header:not(main header) > :last-child { display: none !important; }
      main [data-scene="night"] > :first-child { min-block-size: calc(100dvh - var(--header-height)); }`;
    const picture = await photograph(page, { address: `${web}/${lang}`, lang, wait: 1500, style });
    await picture.jpeg({ quality: 80, mozjpeg: true }).toFile(join(OUT, `share-${lang}.jpg`));
    await page.context().close();
  },
};

const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
try {
  for (const lang of chosen === undefined ? ["ar", "en"] : [chosen]) {
    for (const [name, job] of Object.entries(JOBS)) {
      if (only === undefined || only === name) await job(browser, lang);
    }
  }
} finally {
  await browser.close();
}
for (const lang of ["ar", "en"]) {
  for (const file of [
    ...Object.keys(SCREENS).map((name) => `app-${name}-${lang}.webp`),
    `dashboard-${lang}.webp`,
    `share-${lang}.jpg`,
  ]) {
    const size = statSync(join(OUT, file), { throwIfNoEntry: false })?.size;
    stdout.write(`${file} ${size === undefined ? "missing" : `${Math.round(size / 1024)} KB`}\n`);
  }
}
