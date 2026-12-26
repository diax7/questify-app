import { expect, test, type Page } from "@playwright/test";
import { openDesign, save, saveButton } from "#e2e/design-center.ts";
import { expectBar, onPhone, speak } from "#e2e/live-phone.ts";

/**
 * The names an event gives the app's bar (T-614, FR-1843): both languages stand side by side, an empty pair shows
 * Questify's own names, and a new one is in the phone's bar while it is typed. One language names the place in both
 * (ADR-898). A name with a bracket the app would fill is refused under its field; a saved one survives a reload, and an
 * emptied pair is Questify's name again.
 */

/** The field with the name of one place in the bar, by its label. */
const nameOf = (page: Page, label: string) =>
  page
    .getByRole("group", { name: /^(Bar names|أسماء الشريط)$/ })
    .getByLabel(label, { exact: true });

/** Questify's own names in the empty fields of a group in one language, one after the other. */
const emptyFields = (page: Page, group: string, language: "ar" | "en") =>
  page
    .getByRole("group", { name: group, exact: true })
    .locator(`input[lang=${language}]`)
    .evaluateAll((fields) => fields.map((field) => field.getAttribute("placeholder")));

test("a place in the bar is renamed in one language or both, shown at once, saved, and given back", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await openDesign(page, info.project.name, "texts");
  await expect(page.getByRole("heading", { name: "Words", level: 1 })).toBeVisible();
  const english = nameOf(page, "Rewards (English)");
  const arabic = nameOf(page, "Rewards (Arabic)");
  await expect(english).toHaveAttribute("placeholder", "Rewards");
  await expect(arabic).toHaveAttribute("placeholder", "الجوائز");
  await expect(arabic).toHaveAttribute("dir", "rtl");
  await expect(saveButton(page)).toHaveCount(0);

  // One language is enough: the other one's players see the same name.
  await english.fill("Prizes");
  await expect(arabic).toHaveAttribute("placeholder", /Prizes/);
  await expect(page.getByText("Only in English")).toHaveCount(1);
  await onPhone(page, (app) => expectBar(app, ["Home", "Quests", "Scan", "Map", "Prizes"]));
  await speak(page, "العربية");
  await onPhone(page, (app) =>
    expectBar(app, ["الرئيسية", "المهام", "المسح", "الخريطة", "Prizes"]),
  );
  await arabic.fill("الهدايا");
  await expect(page.getByText("Only in English")).toHaveCount(0);
  await onPhone(page, (app) =>
    expectBar(app, ["الرئيسية", "المهام", "المسح", "الخريطة", "الهدايا"]),
  );

  await english.fill("Prizes {points}");
  await saveButton(page).click();
  await expect(page.getByText("Remove the curly brackets from Rewards (English).")).toBeVisible();
  await expect(english).toHaveAttribute("aria-invalid", "true");
  await expect(english).toBeFocused();
  await english.fill("");
  await expect(english).not.toHaveAttribute("aria-invalid", "true");

  await save(page);
  await page.reload();
  await expect(arabic).toHaveValue("الهدايا");
  await expect(english).toHaveValue("");
  await expect(page.getByText("Only in Arabic")).toHaveCount(1);
  await onPhone(page, (app) => expectBar(app, ["Home", "Quests", "Scan", "Map", "الهدايا"]));

  await arabic.fill("");
  await speak(page, "English");
  await onPhone(page, (app) => expectBar(app, ["Home", "Quests", "Scan", "Map", "Rewards"]));
  await save(page);
  await page.reload();
  await expect(arabic).toHaveValue("");
  await expect(arabic).toHaveAttribute("placeholder", "الجوائز");
});

test("the page is in Arabic, the bar's five stand in the bar's order, and the ranking has a name too", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openDesign(page, info.project.name, "texts", "ar");
  await expect(page.getByRole("heading", { name: "الكلمات", level: 1 })).toBeVisible();
  await expect(nameOf(page, "الجوائز (العربية)")).toHaveAttribute("dir", "rtl");
  await expect(nameOf(page, "الجوائز (الإنجليزية)")).toHaveAttribute("dir", "ltr");
  await expect
    .poll(() => emptyFields(page, "أسماء الشريط", "ar"))
    .toEqual(["الرئيسية", "المهام", "المسح", "الخريطة", "الجوائز"]);
  await expect
    .poll(() => emptyFields(page, "أسماء الشريط", "en"))
    .toEqual(["Home", "Quests", "Scan", "Map", "Rewards"]);
  await expect.poll(() => emptyFields(page, "الصفحات", "ar")).toEqual(["الترتيب"]);

  // The phone opens the page whose name is written, which wears it as its title.
  const pages = page.getByRole("group", { name: "الصفحات", exact: true });
  await pages.getByLabel("الترتيب (العربية)", { exact: true }).fill("السباق");
  await onPhone(page, async (app) => {
    await expect(app.getByRole("heading", { name: "السباق", exact: true })).toBeVisible();
  });
});
