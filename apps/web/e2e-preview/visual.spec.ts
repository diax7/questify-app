import { expect, test, type Page } from "@playwright/test";
import type { Language, MessageKey } from "@questify/shared";
import { arrived, inbox, joinTrail, settled, words } from "#preview/preview.ts";

/**
 * How the key screens look, in both languages, against the approved pictures in `e2e-preview/approved`. A new look is
 * approved with `--update-snapshots`. What changes on its own is covered: clocks, the day, how many of a prize are left.
 */
const SCREENS: readonly Readonly<{ name: string; path: string; ready: MessageKey }>[] = [
  { name: "home", path: "", ready: "nav.ranking" },
  { name: "quests", path: "/quests", ready: "nav.quests" },
  { name: "rewards", path: "/rewards", ready: "goal.next" },
  { name: "map", path: "/venue", ready: "nav.map" },
  { name: "agenda", path: "/agenda", ready: "common.back" },
  { name: "profile", path: "/profile", ready: "signOut.confirm" },
];

const CLOCK = String.raw`\d{1,2}:\d{2}`;
const DAY = String.raw`^\p{L}+،? \d{1,2} \p{L}+$`;

const covered = (page: Page, language: Language) => [
  page.getByText(new RegExp(`${CLOCK}|${DAY}`, "u")),
  page.getByText(new RegExp(words("shop.left", language, { count: String.raw`\d+` }), "u")),
];

/** The player is called differently in every run, and each name has its own width: in the picture all have the same. */
const sameName = (page: Page, username: string) =>
  page.evaluate((name) => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let text = texts.nextNode(); text !== null; text = texts.nextNode())
      if (text.nodeValue?.includes(name) === true)
        text.nodeValue = text.nodeValue.replace(name, "trail0000000");
  }, username);

/** Whether a prize is popular depends on how many runs have reserved it before this one: no picture shows it. */
const withoutPopular = (page: Page, language: Language) =>
  page.getByText(words("rewards.tag.popular", language), { exact: true }).evaluateAll((labels) => {
    for (const label of labels)
      if (label.parentElement !== null) label.parentElement.style.visibility = "hidden";
  });

for (const language of ["en", "ar"] as const) {
  test.describe(`the look of the player app in ${language}`, () => {
    test.use({
      locale: language === "ar" ? "ar-SA" : "en-US",
      contextOptions: { reducedMotion: "reduce" },
    });
    test(`matches the approved pictures (${language})`, async ({ page }) => {
      test.setTimeout(90_000);
      const username = await joinTrail(page, language);
      const { eventId } = await inbox();
      for (const { name, path, ready } of SCREENS) {
        await page.goto(`/play/event/${eventId}${path}`);
        await arrived(page, name, words(ready, language));
        await settled(page, language);
        await page.evaluate(() => document.fonts.ready);
        await sameName(page, username);
        await withoutPopular(page, language);
        await expect.soft(page).toHaveScreenshot(`${language}-${name}.png`, {
          mask: covered(page, language),
          maxDiffPixels: 200,
          animations: "disabled",
          timeout: 10_000,
        });
      }
    });
  });
}
