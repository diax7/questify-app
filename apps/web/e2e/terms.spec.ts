import { expect, test, type Locator, type Page } from "@playwright/test";
import { openDesign, save, saveButton } from "#e2e/design-center.ts";
import { menuLink, openFromMenu, openTab } from "#e2e/nav.ts";

/** One of the event's words: a group of its two forms, each in both languages. */
const wordOf = (page: Page, name: string): Locator =>
  page.getByRole("group", { name, exact: true });

const formOf = (word: Locator, form: "مفرد" | "جمع", language: "ar" | "en"): Locator =>
  word.getByLabel(`${form} (${language === "ar" ? "العربية" : "الإنجليزية"})`, { exact: true });

/** For one, and for more, first in Arabic and then in English. */
const say = async (word: Locator, arabic: [string, string], english: [string, string]) => {
  await formOf(word, "مفرد", "ar").fill(arabic[0]);
  await formOf(word, "جمع", "ar").fill(arabic[1]);
  await formOf(word, "مفرد", "en").fill(english[0]);
  await formOf(word, "جمع", "en").fill(english[1]);
};

/**
 * The event's words (T-117, T-311b, FR-942): the points have their coin on the Look page and their name with the other words
 * on the Words page, each in both languages, of which one is enough (ADR-898). One Save takes everything, and the dashboard
 * says them from then on.
 */
test("the organizer renames the currency, the player and the quest", async ({ page }, info) => {
  test.setTimeout(150_000);
  const { pages: arabic } = await openDesign(page, info.project.name, "design", "ar");
  const english = arabic.replace("/ar/", "/en/");

  // The points are the same group on both pages: the coin on the one, the names on the other.
  const currency = wordOf(page, "النقاط");
  await currency.getByRole("radio", { name: "جوهرة" }).check();
  await currency.getByRole("link", { name: "تعديل الاسم" }).click();
  await expect(page.getByRole("heading", { name: "الكلمات", level: 1 })).toBeVisible();
  await expect(formOf(currency, "مفرد", "ar")).toBeFocused();
  await say(currency, ["جوهرة", "جواهر"], ["gem", "gems"]);
  const player = wordOf(page, "اللاعب");
  const quest = wordOf(page, "المهمة");
  const category = wordOf(page, "الفئة");
  const operator = wordOf(page, "المشغّل");
  await say(player, ["طالب", ""], ["student", ""]);
  await say(quest, ["مغامرة", "مغامرات"], ["mission", "missions 7"]);
  await say(category, ["مرحلة", "مراحل"], ["stage", "stages"]);
  await say(operator, ["مضيف", "مضيفون"], ["", ""]);
  await expect(operator.getByText("بالعربية فقط")).toHaveCount(2);

  // What is in neither language is said once under its pair, and what is wrong with one of them under its field, before
  // anything is sent.
  await saveButton(page).click();
  await expect(player.getByText("اكتبه بالعربية أو الإنجليزية.")).toBeVisible();
  await expect(formOf(player, "جمع", "ar")).toBeFocused();
  await formOf(player, "جمع", "ar").fill("طلاب");
  await formOf(player, "جمع", "en").fill("students");
  await saveButton(page).click();
  await expect(
    quest.getByText("اكتبها بالحروف، دون أرقام أو أقواس. الحد الأقصى: 30."),
  ).toBeVisible();
  await expect(formOf(quest, "جمع", "en")).toBeFocused();
  await formOf(quest, "جمع", "en").fill("missions");
  await save(page);
  await expect(await menuLink(page, "الطلاب")).toBeVisible();

  await page.reload();
  await expect(formOf(player, "جمع", "ar")).toHaveValue("طلاب");
  await expect(formOf(quest, "جمع", "en")).toHaveValue("missions");
  await expect(formOf(operator, "جمع", "ar")).toHaveValue("مضيفون");
  await expect(formOf(operator, "جمع", "en")).toHaveValue("");
  await openTab(page, "المظهر");
  await expect(currency.getByRole("radio", { name: "جوهرة" })).toBeChecked();
  await expect(currency.getByText("جواهر", { exact: true })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "المغامرات" })).toBeVisible();
  await openFromMenu(page, "الطلاب");
  await expect(page.getByRole("heading", { name: "الطلاب", level: 1 })).toBeVisible();

  await page.goto(`${english}/players`);
  await expect(page.getByRole("heading", { name: "Students", level: 1 })).toBeVisible();

  // The builder and the other pages of the event say the event's words (T-311c, FR-942).
  let listReads = 0;
  page.on("request", (request) => {
    if (request.method() === "GET" && /\/events\/[^/]+\/quests$/.test(request.url())) {
      listReads += 1;
    }
  });
  const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
  await page.goto(`${arabic}/quests`);
  await expect(page.getByRole("heading", { name: "المغامرات", level: 1 })).toBeVisible();
  await expect(button("إضافة مغامرة")).toBeVisible();
  await expect(button("إضافة مرحلة")).toBeVisible();
  // The words come with the page and are read once: the list is read on open and after changes, never in a loop.
  await page.waitForTimeout(3_000);
  expect(listReads).toBeLessThan(5);

  await page.goto(`${english}/quests`);
  await expect(page.getByRole("heading", { name: "Missions", level: 1 })).toBeVisible();
  await expect(button("Add mission")).toBeVisible();
  await expect(button("Add stage")).toBeVisible();

  await page.goto(`${arabic}/codes`);
  await expect(page.getByText("لا رموز QR بعد")).toBeVisible();
  await page.goto(`${english}/codes`);
  await expect(page.getByText("No QR codes yet")).toBeVisible();
  await page.goto(`${arabic}/community`);
  await expect(page.getByRole("heading", { name: "الأهداف الجماعية" })).toBeVisible();

  // A field explains itself by its name; what is left to say is behind its info button, in the event's words.
  await page.goto(`${english}/boosts`);
  await page.getByRole("button", { name: "Start a boost" }).first().click();
  const drawer = page.getByRole("dialog");
  const intro = drawer.getByText(/^Double what one stage's missions pay/);
  await expect(intro).toBeHidden();
  // The button is named for what it explains, opens on hover, click and focus, and a click on it closes it again.
  const tip = drawer.getByRole("button", { name: "More information: Stage", exact: true });
  await tip.hover();
  await expect(intro).toBeVisible();
  await tip.click();
  await expect(intro).toBeHidden();
  await tip.click();
  await expect(intro).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(intro).toBeVisible();
  await tip.click();
  await expect(intro).toBeHidden();
  await drawer.getByRole("combobox", { name: "Stage", exact: true }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(tip).toBeFocused();
  await expect(intro).toBeVisible();
});
