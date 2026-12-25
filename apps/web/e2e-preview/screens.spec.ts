import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { Language, MessageKey } from "@questify/shared";
import { readBrokenImages, readContrast, readLayout } from "#e2e/layout.ts";
import { inbox, joinTrail, settled, shown, words } from "#preview/preview.ts";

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
  inEvent("quests", "/quests", "trail.availableFilter"),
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

/** Reads the page without the bottom bar: content scrolls behind it on purpose. The bar is read on its own. */
async function problemsOf(page: Page): Promise<string[]> {
  const bar = await page.addStyleTag({
    content: "[data-testid=dock]{visibility:hidden!important}",
  });
  const layout = await readLayout(page, MIN_APP_TEXT_PX);
  const contrast = await readContrast(page);
  const pictures = await readBrokenImages(page);
  await bar.evaluate((style) => (style as unknown as HTMLElement).remove());
  const axe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return [
    ...(layout.overflow > 0 ? [`scrolls sideways by ${layout.overflow}px`] : []),
    ...layout.overlaps.map((one) => `controls on each other: ${one}`),
    ...layout.textOverlaps.map((one) => `text on text: ${one}`),
    ...layout.smallText.map((one) => `small text: ${one}`),
    ...layout.brokenWords.map((one) => `broken word: ${one}`),
    ...contrast.map((one) => `faint: ${one}`),
    ...pictures.map((one) => `picture did not load: ${one}`),
    ...axe.violations
      .filter((one) => FAILING.has(one.impact ?? ""))
      .map((one) => `axe ${one.id} x${one.nodes.length}: ${one.nodes[0]?.html.slice(0, 100)}`),
  ];
}

/** Pictures the Quests screen uses for two ideas: a quest type and a tab, or two quest types. The coin is a unit. */
const sharedPictures = (page: Page) =>
  page.evaluate(() => {
    const files = [...document.querySelectorAll("[role=button]")]
      .filter((button) => (button as HTMLElement).offsetParent !== null)
      .map((button) => button.querySelector("img")?.src.split("/").pop()?.split(".")[0])
      .filter((file) => file !== undefined && !file.startsWith("coin"));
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
      test.setTimeout(180_000);
      await joinTrail(page, language);
      const { eventId } = await inbox();
      const offers = await readOffers(page, language);
      const found: Record<string, string[]> = offers.length > 0 ? { offers } : {};
      for (const { name, path, ready } of PLAYER_SCREENS) {
        await page.goto(path(eventId));
        await expect(
          page.getByText(words(ready, language)).filter({ visible: true }).first(),
          name,
        ).toBeVisible();
        await settled(page, language);
        const problems = await problemsOf(page);
        if (name === "quests") {
          problems.push(
            ...(await sharedPictures(page)).map((file) => `one picture, two ideas: ${file}`),
          );
        }
        if (problems.length > 0) found[name] = [...new Set(problems)];
      }
      expect(found).toEqual({});
    });
  });
}
