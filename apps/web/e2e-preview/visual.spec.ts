import { expect, test, type Page } from "@playwright/test";
import type { MessageKey } from "@questify/shared";
import { inbox, joinTrail, settled, words } from "#preview/preview.ts";

/**
 * How the key screens look, in both languages, against the approved pictures in `e2e-preview/approved`. A new look is
 * approved with `--update-snapshots`. What changes on its own (the player's name, clocks, the QR code) is covered.
 */
const SCREENS: readonly Readonly<{ name: string; path: string; ready: MessageKey }>[] = [
  { name: "home", path: "", ready: "nav.ranking" },
  { name: "quests", path: "/quests", ready: "nav.quests" },
  { name: "rewards", path: "/rewards", ready: "goal.next" },
  { name: "map", path: "/venue", ready: "nav.map" },
  { name: "agenda", path: "/agenda", ready: "common.back" },
  { name: "profile", path: "/profile", ready: "signOut.confirm" },
];

const covered = (page: Page, username: string) => [
  page.getByText(new RegExp(`${username}|\\d{1,2}:\\d{2}`, "u")),
];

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
        await expect(
          page.getByText(words(ready, language)).filter({ visible: true }).first(),
        ).toBeVisible();
        await settled(page, language);
        await page.evaluate(() => document.fonts.ready);
        await expect.soft(page).toHaveScreenshot(`${language}-${name}.png`, {
          mask: covered(page, username),
          maxDiffPixels: 200,
          animations: "disabled",
          timeout: 10_000,
        });
      }
    });
  });
}
