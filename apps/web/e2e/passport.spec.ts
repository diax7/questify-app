import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openTab } from "#e2e/nav.ts";
import { addQuest, lineIn, newQuest, pressAdd, questRow } from "#e2e/quest-form.ts";

/**
 * A passport quest in the builder (T-304b), in Arabic: its steps and how many are needed, a refusal for asking more
 * than there are, and one printed code per step on the codes page.
 */
test("builds a passport with its steps and prints a code for each step", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);

  const form = await newQuest(page, "passport", "جواز الأجنحة");
  const needed = form.getByRole("textbox", { name: "الخطوات المطلوبة لإكمال البطاقة" });
  await lineIn(form, "الخطوة 1").fill("جناح التقنية");
  // With one step there is nothing to ask.
  await expect(needed).toHaveCount(0);
  await form.getByRole("button", { name: "إضافة خطوة" }).click();
  await lineIn(form, "الخطوة 2").fill("جناح الفنون");
  await needed.fill("3");
  await pressAdd(form);
  await expect(form.getByText("أدخل رقمًا من 1 إلى 2.")).toBeVisible();
  await expect(needed).toBeFocused();
  await needed.fill("2");
  await addQuest(form);
  await expect(questRow(page, "جواز الأجنحة")).toBeVisible();

  await openTab(page, "رموز QR");
  await expect(page.getByRole("heading", { name: "رموز QR", level: 1 })).toBeVisible();
  for (const step of ["جناح التقنية", "جناح الفنون"]) {
    const sign = page.getByRole("listitem").filter({
      has: page.getByRole("img", { name: `رمز QR، مهمة: «جواز الأجنحة - ${step}»` }),
    });
    // oxlint-disable-next-line no-await-in-loop -- one sign after the other.
    await expect(sign.getByText(step, { exact: true })).toBeVisible();
    // oxlint-disable-next-line no-await-in-loop
    await expect(sign.getByText("جواز الأجنحة", { exact: true })).toBeVisible();
  }
});
