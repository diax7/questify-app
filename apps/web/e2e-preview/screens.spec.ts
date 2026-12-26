import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { Language, MessageKey } from "@questify/shared";
import { readBrokenImages, readContrast, readLayout } from "#e2e/layout.ts";
import { arrived, inbox, joinTrail, settled, shown, words } from "#preview/preview.ts";

/**
 * Every key screen of the player app, read the way the dashboard's pages are (`layout.spec.ts`, `a11y.spec.ts`): nothing
 * scrolls sideways or overlaps, no small or faint text, every picture loads, no serious accessibility problem, and one
 * picture stands for one idea on the Quests screen. A new player screen is added here.
 */
type Screen = Readonly<{ name: string; path: (event: string) => string; ready: MessageKey }>;
const inEvent = (name: string, path: string, ready: MessageKey): Screen => ({
  name,
  path: (event) => `/play/event/${event}${path}`,
  ready,
});
const own = (name: string, ready: MessageKey): Screen => ({
  name,
  path: () => `/play/${name}`,
  ready,
});
export const PLAYER_SCREENS: readonly Screen[] = [
  inEvent("event-home", "", "nav.ranking"),
  inEvent("quests", "/quests", "market.list"),
  inEvent("rewards", "/rewards", "goal.next"),
  inEvent("map", "/venue", "nav.map"),
  inEvent("ranking", "/ranking", "ranking.scopeEvent"),
  inEvent("event-history", "/history", "common.back"),
  inEvent("agenda", "/agenda", "common.back"),
  inEvent("announcements", "/announcements", "common.back"),
  inEvent("event-info", "/info", "common.back"),
  inEvent("event-profile", "/profile", "signOut.confirm"),
  own("home", "nav.explore"),
  own("explore", "explore.ranking.title"),
  own("daily-word", "daily.word.title"),
  own("daily-challenge", "daily.challenge.title"),
  own("questify-quests", "questifyQuests.title"),
  own("journey", "me.levels"),
  own("profile", "signOut.confirm"),
  own("edit-profile", "signIn.username"),
  own("locker", "locker.character"),
  own("achievements", "achievements.title"),
  own("passport", "eventHistory.title"),
  { name: "past-events", path: () => "/play/event-history", ready: "eventHistory.title" },
  own("my-qr", "myQr.title"),
];
/** The smallest text the app draws on purpose: the names under the tabs. */
const MIN_APP_TEXT_PX = 12;
const FAILING = new Set(["serious", "critical"]);
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/**
 * What stands on a light that is a picture beside it, and not under it, so the reader takes the night behind both for its
 * ground. Measured in the picture itself on 25 December 2026: the lit step of the ranking, 5.3:1 at its darkest place.
 */
const ON_A_LIGHT: Readonly<Record<string, readonly MessageKey[]>> = {
  ranking: ["eventHome.noRank"],
};

/** Each of them is excused once on its page: the same words at another place are read like all others. */
const unseenLight = (name: string, language: Language) => {
  const texts = (ON_A_LIGHT[name] ?? []).map((key) => words(key, language));
  const left = new Set(texts.length === 0 ? [] : [...texts, "–"]);
  return (problem: string) => {
    const text = [...left].find((one) => problem.startsWith(`faint: <div> "${one}"`));
    return text !== undefined && left.delete(text);
  };
};

/** Takes these parts off the page until the answer is called. */
async function without(page: Page, ...parts: readonly string[]): Promise<() => Promise<void>> {
  const selector = parts.map((part) => `[data-testid=${part}]`).join();
  const rule = await page.addStyleTag({ content: `${selector}{visibility:hidden!important}` });
  return () => rule.evaluate((style) => (style as unknown as HTMLElement).remove());
}

/**
 * Names of buttons that lack what can be read on them (WCAG 2.5.3): people who speak to their phone say what they read. axe
 * takes every number on a card for its label, also one that the app hides from a screen reader because the name says it in
 * full words ("+50" is "Points: +50"), and reads only what is on the screen. This reads all buttons, without those parts.
 */
const unnamed = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[role=button][aria-label]")].flatMap((button) => {
      const name = button.getAttribute("aria-label") ?? "";
      const read = button.cloneNode(true) as HTMLElement;
      for (const part of read.querySelectorAll("[aria-hidden=true]")) part.remove();
      const lines = document.createTreeWalker(read, NodeFilter.SHOW_TEXT);
      let seen = "";
      while (lines.nextNode() !== null) seen += ` ${lines.currentNode.textContent ?? ""}`;
      const [called = "", label = ""] = [name, seen].map((text) =>
        text
          .toLowerCase()
          .split(/[^\p{L}\p{M}\p{N}]+/u)
          .filter(Boolean)
          .join(" "),
      );
      const fits = button.offsetParent === null || ` ${called} `.includes(` ${label} `);
      return fits || label === "" ? [] : [`"${seen.trim()}" is called "${name}"`];
    }),
  );

/**
 * Reads the page without the bottom bar: content scrolls behind it on purpose. The bar is read on its own. How far the pins
 * and names of a map keep off each other is held by the map itself (`lay-out.test.ts`): on it they lie closer than on a page,
 * and its letters are as small as a map's. The list under it has the same places in full size.
 */
async function problemsOf(page: Page): Promise<string[]> {
  const layoutParts = await without(page, "dock", "map");
  const layout = await readLayout(page, MIN_APP_TEXT_PX);
  await layoutParts();
  const bar = await without(page, "dock");
  const contrast = await readContrast(page);
  const pictures = await readBrokenImages(page);
  await bar();
  const axe = await new AxeBuilder({ page })
    .withTags(WCAG)
    .disableRules(["label-content-name-mismatch"])
    .analyze();
  return [
    ...(layout.overflow > 0 ? [`scrolls sideways by ${layout.overflow}px`] : []),
    ...layout.overlaps.map((one) => `controls on each other: ${one}`),
    ...layout.textOverlaps.map((one) => `text on text: ${one}`),
    ...layout.smallText.map((one) => `small text: ${one}`),
    ...layout.brokenWords.map((one) => `broken word: ${one}`),
    ...contrast.map((one) => `faint: ${one}`),
    ...pictures.map((one) => `picture did not load: ${one}`),
    ...(await unnamed(page)).map((one) => `called otherwise: ${one}`),
    ...axe.violations
      .filter((one) => FAILING.has(one.impact ?? ""))
      .map((one) => `axe ${one.id} x${one.nodes.length}: ${one.nodes[0]?.html.slice(0, 100)}`),
  ];
}

/**
 * Pictures the Quests screen uses for two ideas, such as a tab and a stage. The coin is a unit, and two votes are one idea:
 * that every quest type has a picture and a seal of its own is held by `meaning.test.ts`.
 */
const sharedPictures = (page: Page) =>
  page.evaluate(() => {
    const files = [...document.querySelectorAll("[role=button]")]
      .filter((button) => (button as HTMLElement).offsetParent !== null)
      .map((button) => button.querySelector("img")?.src.split("/").pop()?.split(".")[0])
      .filter((file) => file !== undefined && !/^(?:coin|quest|seal)-/u.test(file));
    return [...new Set(files.filter((file, index) => files.indexOf(file) !== index))];
  });

/** The first landing on Home asks about offers, once. That page is read and answered here, so that Home can be read. */
async function readOffers(page: Page, language: Language): Promise<string[]> {
  await page.goto("/play/home");
  await expect(shown(page, words("marketing.title", language)), "offers").toBeVisible();
  const problems = await problemsOf(page);
  await shown(page, words("marketing.skip", language)).click();
  await expect(page).toHaveURL(/\/play\/event\//u);
  return problems;
}

for (const language of ["en", "ar"] as const) {
  test.describe(`the player's screens in ${language}`, () => {
    test.use({ locale: language === "ar" ? "ar-SA" : "en-US" });
    test(`read clean (${language})`, async ({ page }) => {
      test.setTimeout(420_000);
      await joinTrail(page, language);
      const { eventId } = await inbox();
      expect.soft(await readOffers(page, language), "offers").toEqual([]);
      for (const { name, path, ready } of PLAYER_SCREENS) {
        await page.goto(path(eventId));
        await arrived(page, name, words(ready, language));
        await settled(page, language);
        const unseen = unseenLight(name, language);
        const problems = (await problemsOf(page)).filter((problem) => !unseen(problem));
        if (name === "quests") {
          problems.push(
            ...(await sharedPictures(page)).map((file) => `one picture, two ideas: ${file}`),
          );
        }
        // Said page by page: a run that stops early has still told what it found.
        expect.soft([...new Set(problems)], name).toEqual([]);
      }
    });
  });
}
