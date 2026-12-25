import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openFromMenu, openMore } from "#e2e/nav.ts";
import { MORE_OPTIONS, addQuest, newQuest, openFold, pressAdd, questRow } from "#e2e/quest-form.ts";

/**
 * Operators (T-204): a scan quest offers both ways to verify it (T-205); the owner makes a personal operator code and a
 * batch in a drawer, sees each on the screen ready to print, shows them again from the list, and cancels one after a
 * question.
 */
test("the owner invites operators and prints their codes", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);

  // FR-301: a scan quest is verified by its printed QR, by staff scanning My QR, or both; never neither.
  const quest = await newQuest(page, "scan_qr", "بوابة الدخول");
  await openFold(quest, MORE_OPTIONS);
  const questQr = quest.getByRole("checkbox", { name: "مسح رمز مهمة بالجوال" });
  const myQr = quest.getByRole("checkbox", { name: "مسح رمز لاعب في المحطة" });
  await expect(questQr).toBeChecked();
  await expect(myQr).not.toBeChecked();
  await questQr.uncheck();
  await pressAdd(quest);
  await expect(quest.getByText("اختر طريقة واحدة على الأقل.")).toBeVisible();
  await expect(questQr).toBeFocused();
  await myQr.check();
  await addQuest(quest);
  await expect(questRow(page, "بوابة الدخول")).toBeVisible();

  const eventPage = page.url().replace(/\/quests$/, "");
  await page.goto(eventPage);
  await openFromMenu(page, "في الموقع");
  await expect(page.getByRole("heading", { name: "المشغّلون", level: 1 })).toBeVisible();
  await expect(page.getByText("لا يوجد مشغّلون بعد")).toBeVisible();
  const main = page.getByRole("main");
  const add = main.getByRole("button", { name: "إضافة مشغّل" }).first();
  const form = page.getByRole("dialog", { name: "إضافة مشغّل" });
  const create = form.getByRole("button", { name: "إنشاء" });
  const name = form.getByRole("textbox", { name: "الاسم" });
  const rows = main.getByRole("listitem");

  await add.click();
  await create.click();
  await expect(form.getByText("اكتب الاسم")).toBeVisible();
  await expect(name).toBeFocused();
  await name.fill("نورة");
  await form.getByLabel("الصلاحيات").selectOption({ label: "المسح فقط" });
  await create.click();
  // The code is there at once, to be scanned from the screen, copied or printed.
  const code = page.getByRole("dialog", { name: "نورة" });
  await expect(code.getByRole("img", { name: "رمز مشغّل: نورة" })).toBeVisible();
  await expect(code.getByRole("button", { name: "طباعة الرموز" })).toBeEnabled();
  await code.getByRole("button", { name: "إغلاق" }).click();
  await expect(code).toHaveCount(0);
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("لم تُستخدم");

  await add.click();
  await form.getByRole("radio", { name: "مجموعة رموز" }).check();
  await name.fill("فريق البوابة");
  await form.getByRole("textbox", { name: "العدد" }).fill("3");
  await create.click();
  const batch = page.getByRole("dialog", { name: "الرموز: 3" });
  await expect(batch.getByRole("img", { name: /رمز مشغّل: فريق البوابة/ })).toHaveCount(3);
  await batch.getByRole("button", { name: "إغلاق" }).click();
  await expect(rows.filter({ hasText: "لم تُستخدم" })).toHaveCount(4);

  // A code can be shown again from its row, and all that are left to use together from the page's menu.
  const again = page.getByRole("button", { name: "عرض الرمز: نورة" });
  await again.click();
  await expect(code.getByRole("img", { name: "رمز مشغّل: نورة" })).toBeVisible();
  await code.getByRole("button", { name: "إغلاق" }).click();
  await expect(again).toBeFocused();
  await main.getByRole("button", { name: "إجراءات أخرى", exact: true }).click();
  await page.getByRole("menuitem", { name: "طباعة الرموز" }).click();
  const all = page.getByRole("dialog", { name: "الرموز: 4" });
  await expect(all.getByRole("img", { name: /رمز مشغّل: / })).toHaveCount(4);
  await all.getByRole("button", { name: "إغلاق" }).click();

  await (await openMore(page, "نورة")).getByRole("menuitem", { name: "إلغاء الرمز" }).click();
  const cancelling = page.getByRole("alertdialog");
  await expect(cancelling.getByRole("heading")).toContainText("نورة");
  await cancelling.getByRole("button", { name: "إلغاء الرمز" }).click();
  await expect(page.getByRole("status").filter({ hasText: "أُلغي الرمز" })).toBeVisible();
  await expect(rows.filter({ hasText: "نورة" })).toContainText("أُلغيت");
  await expect(page.getByRole("button", { name: /^عرض الرمز: / })).toHaveCount(3);
});
