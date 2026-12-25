import { expect, test, type Page } from "@playwright/test";
import type { Language } from "@questify/shared";
import { openDesign, save, saveButton } from "#e2e/design-center.ts";
import { expectBar, onPhone, speak } from "#e2e/live-phone.ts";

/**
 * The names an event gives the app's bar (T-614, FR-1843): an empty box shows Questify's own name, a new one is in the
 * phone's bar while it is typed, and one switch turns the boxes and the phone to the other language. A name with a bracket
 * the app would fill is refused under its field, whichever language the page is switched to; a saved one survives a reload,
 * and an emptied box is Questify's name again.
 */

/** The box with the name of one place in the bar, in one language: only the one the page is switched to is there. */
const nameOf = (page: Page, place: string, language: Language) =>
  page
    .getByRole("group", { name: /^(Bar names|أسماء الشريط)$/ })
    .getByLabel(place, { exact: true })
    .and(page.locator(`[lang=${language}]`));

/** Questify's own names in the empty boxes of a group, one after the other. */
const emptyBoxes = (page: Page, group: string) =>
  page
    .getByRole("group", { name: group, exact: true })
    .getByRole("textbox")
    .evaluateAll((boxes) => boxes.map((box) => box.getAttribute("placeholder")));

test("a place in the bar is renamed in both languages, shown at once, saved, and given back", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await openDesign(page, info.project.name, "texts");
  await expect(page.getByRole("heading", { name: "Words", level: 1 })).toBeVisible();
  const english = nameOf(page, "Rewards", "en");
  const arabic = nameOf(page, "Rewards", "ar");
  await expect(english).toHaveAttribute("placeholder", "Rewards");
  await expect(saveButton(page)).toHaveCount(0);
  await english.fill("Prizes");
  await onPhone(page, (app) => expectBar(app, ["Home", "Quests", "Scan", "Map", "Prizes"]));

  await speak(page, "العربية");
  await expect(english).toHaveCount(0);
  await expect(arabic).toHaveAttribute("placeholder", "الجوائز");
  await expect(arabic).toHaveAttribute("dir", "rtl");
  await arabic.fill("الهدايا");
  await onPhone(page, (app) =>
    expectBar(app, ["الرئيسية", "المهام", "المسح", "الخريطة", "الهدايا"]),
  );

  // What is wrong stands in the language the page is not switched to: Save turns the page to it.
  await speak(page, "English");
  await english.fill("Prizes {points}");
  await speak(page, "العربية");
  await expect(english).toHaveCount(0);
  await saveButton(page).click();
  await expect(page.getByText("Remove the curly brackets from Rewards (English).")).toBeVisible();
  await expect(english).toHaveAttribute("aria-invalid", "true");
  await expect(english).toBeFocused();
  await english.fill("Prizes");
  await expect(english).not.toHaveAttribute("aria-invalid", "true");

  await save(page);
  await page.reload();
  await expect(english).toHaveValue("Prizes");
  await speak(page, "العربية");
  await expect(arabic).toHaveValue("الهدايا");

  await speak(page, "English");
  await english.fill("");
  await onPhone(page, (app) => expectBar(app, ["Home", "Quests", "Scan", "Map", "Rewards"]));
  await save(page);
  await page.reload();
  await expect(english).toHaveValue("");
  await expect(english).toHaveAttribute("placeholder", "Rewards");
});

test("the page is in Arabic, the bar's five stand in the bar's order, and the ranking and the profile have a name too", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openDesign(page, info.project.name, "texts", "ar");
  await expect(page.getByRole("heading", { name: "الكلمات", level: 1 })).toBeVisible();
  await expect(nameOf(page, "الجوائز", "ar")).toHaveAttribute("dir", "rtl");
  await expect(nameOf(page, "الجوائز", "en")).toHaveCount(0);
  await expect
    .poll(() => emptyBoxes(page, "أسماء الشريط"))
    .toEqual(["الرئيسية", "المهام", "المسح", "الخريطة", "الجوائز"]);
  await expect.poll(() => emptyBoxes(page, "الصفحات")).toEqual(["الترتيب", "ملفي"]);
});
