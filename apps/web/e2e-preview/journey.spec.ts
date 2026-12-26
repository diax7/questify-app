import { expect, test, type Page } from "@playwright/test";
import type { Language, MessageKey } from "@questify/shared";
import { handOver, joinTrail, sheet, shown, words } from "#preview/preview.ts";

/**
 * One person's whole evening on the trail, in each language: join, a wrong code, a right code, a vote sent without a
 * connection, a prize reserved and handed over, the history, a reload and the ranking. The money rule is read on the
 * screen: spending lowers the balance in the purse, and the ranking still counts every point.
 */
const TRAIL = {
  en: {
    code: "The lantern password",
    vote: "Choose a sky color",
    pick: "Turquoise",
    prize: "Brass lantern pin",
  },
  ar: {
    code: "كلمة سر الفانوس",
    vote: "اختر لون السماء",
    pick: "فيروزي",
    prize: "دبوس فانوس نحاسي",
  },
} as const;

/** The app as one player sees it: the texts of their language and the controls the steps below press. */
function walk(page: Page, language: Language) {
  const text = (key: MessageKey, more?: Record<string, string>) => words(key, language, more);
  const row = (title: string) => page.getByRole("button", { name: new RegExp(title, "u") }).last();
  const press = (key: MessageKey) =>
    sheet(page)
      .getByRole("button", { name: text(key), exact: true })
      .last()
      .click();
  return {
    trail: TRAIL[language],
    text,
    row,
    press,
    tab: (key: MessageKey) =>
      page
        .getByRole("button", { name: text(key), exact: true })
        .last()
        .click(),
    answer: () => sheet(page).getByRole("alert"),
    /** The purse in the header: what is left to spend. */
    purse: (balance: number) =>
      expect(
        page
          .getByRole("button", { name: `${text("eventHome.balance")} ${balance}`, exact: true })
          .filter({ visible: true }),
      ).toBeVisible(),
  };
}

/** The seal of a finished quest: it falls in the quest's own page, says what it gave, and leads back to the trail. */
async function sealed(page: Page, language: Language, points: string) {
  const back = page.getByRole("button", { name: words("moment.backToTrail", language) });
  await expect(sheet(page)).toContainText(points);
  await back.click();
  await expect(back).toHaveCount(0);
}

async function typesTheCode(page: Page, language: Language) {
  const { trail, text, row, press, tab, answer } = walk(page, language);
  await tab("nav.quests");
  await row(trail.code).click();
  const code = sheet(page).getByLabel(text("questsTab.codeLabel"), { exact: true });
  await code.fill("WRONG");
  await press("questsTab.submit");
  await expect(answer()).toBeVisible();
  await code.fill("GLOW");
  await press("questsTab.submit");
  await sealed(page, language, "+50");
}

async function votesWithoutConnection(page: Page, language: Language) {
  const { trail, text, row, press, answer } = walk(page, language);
  await row(trail.vote).click();
  await sheet(page).getByRole("radio", { name: trail.pick }).click();
  await page.context().setOffline(true);
  await press("play.vote.send");
  await expect(answer()).toContainText(text("join.network"));
  await page.context().setOffline(false);
  await press("play.vote.send");
  await sealed(page, language, "+15");
}

async function reservesThePrize(page: Page, language: Language) {
  const { trail, text, row, tab, purse } = walk(page, language);
  await tab("nav.rewards");
  await purse(65);
  await row(trail.prize).click();
  const reserve = sheet(page).getByRole("button", {
    name: new RegExp(`^${text("souk.reserve")} .*40`, "u"),
  });
  await reserve.click();
  // Before a first reservation the terms are read, and the same button stands under them.
  await expect(sheet(page).getByText(text("shop.rulesTitle"), { exact: true })).toBeVisible();
  await reserve.click();
  await expect(sheet(page).getByText(text("market.reserved"), { exact: true })).toBeVisible();
}

async function collectsThePrize(page: Page, language: Language, event: string, username: string) {
  const { trail, text, press, purse } = walk(page, language);
  await page.goto(`${event}/rewards`);
  await purse(25);
  // The ticket lies on the lane, above the shelf with the prize.
  await page
    .getByRole("button", { name: new RegExp(`^${trail.prize}`, "u") })
    .first()
    .click();
  await press("shop.collect");
  // The ticket's button opens My QR, which names what is being collected until the desk is done.
  await expect(page).toHaveURL(/\/play\/my-qr/u);
  await expect(
    page.getByText(new RegExp(trail.prize, "u")).filter({ visible: true }).last(),
  ).toBeVisible();
  await handOver(username, TRAIL.en.prize);
  // The ticket is torn in front of the player, and is among the used ones from then on.
  await expect(shown(page, text("souk.pickedUp"))).toBeVisible();
  await page.goto(`${event}/rewards`);
  await purse(25);
  // The only used ticket lies at the end of the lane as its torn slip, and opens from there.
  await page
    .getByRole("button", { name: new RegExp(`^${trail.prize}.*${text("souk.pickedUp")}`, "u") })
    .last()
    .click();
  await expect(sheet(page).getByText(text("souk.pickedUp"), { exact: true })).toBeVisible();
}

for (const language of ["en", "ar"] as const) {
  test.describe(`a whole evening in ${language}`, () => {
    test.use({ locale: language === "ar" ? "ar-SA" : "en-US" });

    test(`a player joins, plays, loses the connection, collects a prize (${language})`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      const crashes: string[] = [];
      page.on("pageerror", (error) => crashes.push(error.message));

      const username = await test.step("joins", () => joinTrail(page, language));
      const event = page.url().replace(/\/?(\?.*)?$/u, "");
      await test.step("a wrong code pays nothing, the right one 50", () =>
        typesTheCode(page, language));
      await test.step("a vote sent without a connection keeps the choice and pays once", () =>
        votesWithoutConnection(page, language));
      await test.step("reserving lowers the balance and not the score", () =>
        reservesThePrize(page, language));
      await test.step("a reload keeps the pass, and the desk hands the prize over", () =>
        collectsThePrize(page, language, event, username));
      await test.step("the ranking counts the score, not what is left", async () => {
        await page.goto(`${event}/ranking`);
        // The way to the next place may stand between the name and the score.
        await expect(
          page.getByRole("button", { name: new RegExp(`${username}.* 65$`, "u") }),
        ).toBeVisible();
      });
      expect(crashes).toEqual([]);
    });
  });
}
