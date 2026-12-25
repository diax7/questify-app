import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openFromMenu, openMore, openTab } from "#e2e/nav.ts";

/**
 * Souvenirs (T-402b), in Arabic: the owner adds a frame for everyone who joined, changes the draft's name, reads the promise
 * before it is activated, and stops it; a second draft is deleted. Which places are wrong is said under them, and what
 * counts for the people chosen stands behind the info button.
 */
test("the owner adds, changes, activates and stops a souvenir", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await page.goto(page.url().replace(/\/quests$/, ""));
  await openFromMenu(page, "متجر الجوائز");
  await openTab(page, "التذكارات");
  await expect(page.getByRole("heading", { name: "تذكارات الفعالية", level: 1 })).toBeVisible();
  await expect(page.getByText("لا تذكارات بعد")).toBeVisible();

  await page.getByRole("button", { name: "إضافة تذكار" }).first().click();
  const added = page.getByRole("dialog", { name: "تذكار جديد" });
  await added.getByRole("radio", { name: "أصحاب مراكز محددة" }).check();
  await added.getByLabel("من المركز").fill("20");
  await added.getByLabel("إلى المركز").fill("4");
  await added.getByLabel("الاسم بالعربية").fill("تذكار نجد");
  await expect(added.getByLabel("إلى المركز")).toHaveAttribute("aria-invalid", "true");
  await added.getByLabel("من المركز").fill("4");
  await added.getByLabel("إلى المركز").fill("20");
  await added.getByRole("button", { name: "معلومات إضافية" }).hover();
  await expect(page.getByText(/للمراكز من 4 إلى 20/)).toBeVisible();
  await added.getByRole("radio", { name: "كل من انضم" }).check();
  await expect(added.getByLabel("من المركز")).toHaveCount(0);
  await added.getByLabel("الاسم بالإنجليزية").fill("Najd souvenir");
  await added.getByRole("button", { name: "إضافة تذكار" }).click();
  await expect(added).toHaveCount(0);

  const row = (name: string) => page.getByRole("listitem").filter({ hasText: name });
  await expect(row("تذكار نجد")).toContainText("مسودة");
  await expect(row("تذكار نجد")).toContainText("كل من انضم");
  await row("تذكار نجد").getByRole("link", { name: "تذكار نجد" }).click();
  const draft = page.getByRole("dialog", { name: "تذكار نجد" });
  await draft.getByLabel("الاسم بالعربية").fill("تذكار الرحلة");
  await draft.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(draft).toHaveCount(0);

  const trip = row("تذكار الرحلة");
  await trip.getByRole("button", { name: "تفعيل التذكار: تذكار الرحلة" }).click();
  const asked = page.getByRole("alertdialog");
  await expect(asked).toContainText("من كسبه يبقى له");
  await asked.getByRole("button", { name: "تفعيل التذكار" }).click();
  await expect(trip).toContainText("نشط");
  await expect(trip.getByRole("link")).toHaveCount(0);
  await (
    await openMore(page, "تذكار الرحلة")
  )
    .getByRole("menuitem", { name: "إيقاف المنح" })
    .click();
  await asked.getByRole("button", { name: "إيقاف المنح" }).click();
  await expect(trip).toContainText("متوقف");

  await page.getByRole("button", { name: "إضافة تذكار" }).click();
  await added.getByText("لقب", { exact: true }).click();
  await added.getByLabel("الاسم بالعربية").fill("صديق نجد");
  await added.getByLabel("الاسم بالإنجليزية").fill("Friend of Najd");
  await added.getByRole("button", { name: "إضافة تذكار" }).click();
  await expect(row("صديق نجد")).toContainText("مسودة");
  await (await openMore(page, "صديق نجد")).getByRole("menuitem", { name: "حذف المسودة" }).click();
  await asked.getByRole("button", { name: "حذف المسودة" }).click();
  await expect(row("صديق نجد")).toHaveCount(0);

  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
});
