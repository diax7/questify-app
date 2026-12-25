import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { MORE_OPTIONS, addQuest, newQuest, openFold, openForm, questRow } from "#e2e/quest-form.ts";

/**
 * Mini-games in the dashboard (T-305, T-305c), in Arabic, right to left, on the desktop and the phone screen: a game
 * quest with its game (all four), level, attempts and what players have to reach, and the event's mini-games switch.
 */

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("builds a game quest with its level, unlimited attempts and what players have to reach", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  const form = await newQuest(page, "game", "تحدي الذاكرة");
  // The server judges every round, so there is no way of verifying it to choose.
  await openFold(form, MORE_OPTIONS);
  await expect(form.getByRole("checkbox", { name: "الظهور في التطبيق" })).toBeVisible();
  await expect(form.getByRole("group", { name: "طريقة التحقق" })).toHaveCount(0);
  await expect(form.getByRole("group", { name: "اللعبة" }).locator("label")).toHaveText([
    "لعبة الذاكرة",
    "أحجية الصورة المنزلقة",
    "الالتقاط",
    "النقر السريع",
  ]);
  await form.getByRole("radio", { name: "متوسط" }).check();
  await expect(form.getByText("اعثر على جميع الأزواج (8) في 20 حركة أو أقل.")).toBeVisible();
  await form.getByRole("radio", { name: "الالتقاط" }).check();
  await expect(form.getByText("التقط 30 عنصرًا على الأقل من 40.")).toBeVisible();
  await form.getByRole("radio", { name: "النقر السريع" }).check();
  await expect(form.getByText("اجمع 28 نقطة خلال 30 ثانية. كل نقرة خاطئة تخصم نقطة.")).toBeVisible();
  const wait = { name: "الدقائق بين الجولات" };
  await expect(form.getByRole("textbox", { name: "عدد المحاولات" })).toHaveValue("1");
  await expect(form.getByRole("textbox", wait)).toHaveCount(0);
  await form.getByRole("checkbox", { name: "محاولات غير محدودة" }).check();
  await form.getByRole("textbox", wait).fill("15");
  await form.getByRole("radio", { name: "أحجية الصورة المنزلقة" }).check();
  await expect(form.getByText("أعد ترتيب الصورة خلال 180 ثانية.")).toBeVisible();

  await addQuest(form);
  await expect(questRow(page, "تحدي الذاكرة")).toBeVisible();
  const saved = await openForm(page, "تحدي الذاكرة");
  await expect(saved.getByRole("radio", { name: "أحجية الصورة المنزلقة" })).toBeChecked();
  await expect(saved.getByRole("radio", { name: "متوسط" })).toBeChecked();
  await expect(saved.getByRole("textbox", wait)).toHaveValue("15");
  await expectNoSidewaysScroll(page);
});

test("the owner switches mini-games off and on for the event", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await page.goto(page.url().replace(/\/quests$/, "/features"));

  const box = page.getByLabel("إظهار الألعاب المصغّرة في التطبيق");
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(box).not.toBeChecked();
  await expect(box).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(box).toBeChecked();
  await expectNoSidewaysScroll(page);
});
