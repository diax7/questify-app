import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openFromMenu, openMore, openTab } from "#e2e/nav.ts";

/**
 * Community quests on the dashboard (T-306b, T-306c), in Arabic: the event's switch and its warning, then a goal whose
 * milestone unlocks a category, made on the Community page in a drawer, listed as scheduled with the way to it and what
 * it unlocks, edited, and deleted after a confirmation.
 */
test("switches community quests, builds a goal with an unlock milestone, edits and deletes it", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await page.goto(page.url().replace(/\/quests$/, "/features"));
  const toggle = page.getByLabel("تشغيل الأهداف الجماعية في الفعالية");
  await expect(toggle).toBeChecked();
  // What turning it off costs stands behind the info button of its name.
  await expect(
    page.getByText("إيقافها يُنهي الهدف الجاري والأهداف المجدولة، ويبقى ما كانت ستفتحه مقفلًا."),
  ).toBeAttached();

  await openFromMenu(page, "المهام");
  await openTab(page, "الأهداف الجماعية");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "الأهداف الجماعية", level: 1 })).toBeVisible();
  await expect(page.getByText("لا أهداف جماعية بعد")).toBeVisible();
  const TITLE = "أضيئوا البرج";
  const target = { name: "الهدف", exact: true };
  await main.getByRole("button", { name: "إضافة هدف جماعي" }).first().click();
  const form = page.getByRole("dialog", { name: "إضافة هدف جماعي" });
  await form.getByRole("textbox", { name: "العنوان بالعربية" }).fill(TITLE);
  await expect(form.getByText("يرى الجميع عنوان الهدف، فلا تذكر فيه محتوى مخفيًا.")).toBeAttached();
  await form.getByRole("textbox", target).fill("1000");
  await form.getByLabel("يبدأ", { exact: true }).fill("2030-11-01T10:00");
  await form.getByLabel("ينتهي", { exact: true }).fill("2030-11-01T11:00");
  await form.getByRole("textbox", { name: "نقاط", exact: true }).fill("20");
  await form.getByRole("button", { name: "إضافة مرحلة" }).click();
  const milestone = form.getByRole("group", { name: "المرحلة 1", exact: true });
  await milestone.getByRole("textbox", { name: "عند بلوغ" }).fill("250");
  await milestone.getByRole("radio", { name: "فتح عنصر" }).check();
  const opens = milestone.getByRole("combobox", { name: "ما الذي يُفتح" });
  await opens.selectOption({ label: "عام" });
  await expect(milestone.getByText(/^يظهر مقفلًا من لحظة الحفظ/)).toBeAttached();
  await form.getByRole("button", { name: "إضافة هدف جماعي" }).click();
  await expect(page.getByText("حُفظت", { exact: true })).toBeVisible();
  await expect(form).toHaveCount(0);

  const goal = main.getByRole("listitem").filter({ has: page.getByRole("link", { name: TITLE }) });
  await expect(goal.getByText("مجدول", { exact: true })).toBeVisible();
  await expect(goal.getByText("0 من 1,000")).toBeVisible();
  // The way to it stands under its name, with what each step gives.
  await expect(main.getByRole("progressbar", { name: "تقدّم الجميع" })).toBeVisible();
  await expect(main.getByText("250", { exact: true })).toBeVisible();
  await expect(main.getByText(/^يفتح .*عام/)).toBeVisible();
  await expect(main.getByText("1,000", { exact: true })).toBeVisible();

  await goal.getByRole("link", { name: TITLE }).click();
  const saved = page.getByRole("dialog", { name: TITLE });
  await saved.getByRole("textbox", target).fill("2000");
  await saved.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(saved).toHaveCount(0);
  await expect(goal.getByText("0 من 2,000")).toBeVisible();

  await (await openMore(page, TITLE)).getByRole("menuitem", { name: "حذف" }).click();
  const asks = page.getByRole("alertdialog", { name: "حذف الهدف؟" });
  await asks.getByRole("button", { name: "حذف" }).click();
  await expect(page.getByText("حُذفت", { exact: true })).toBeVisible();
  await expect(page.getByText("لا أهداف جماعية بعد")).toBeVisible();
});
