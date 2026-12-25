import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import {
  MORE_OPTIONS,
  addQuest,
  lineIn,
  newQuest,
  openFold,
  openForm,
  pressAdd,
  questRow,
} from "#e2e/quest-form.ts";

/**
 * Challenge, survey and share quests in the builder (T-303), in Arabic: a challenge with no method to choose, a survey
 * with a choice and a rating question that are there when it is opened again, and a share with its message and link.
 */
test("builds a challenge, a survey and a share quest", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);

  const challenge = await newQuest(page, "challenge", "تحدي الرماية");
  await expect(challenge.getByText(/يُؤكَّد هذا التحدي/)).toBeAttached();
  await openFold(challenge, MORE_OPTIONS);
  await expect(challenge.getByRole("checkbox", { name: "الظهور في التطبيق" })).toBeVisible();
  await expect(challenge.getByRole("group", { name: "طريقة التحقق" })).toHaveCount(0);
  await addQuest(challenge);
  await expect(questRow(page, "تحدي الرماية")).toBeVisible();

  const survey = await newQuest(page, "survey", "رأيك في الفعالية");
  await openFold(survey, MORE_OPTIONS);
  await expect(survey.getByRole("checkbox", { name: "الظهور في التطبيق" })).toBeVisible();
  await expect(survey.getByRole("textbox", { name: /^أقصى عدد مرات/ })).toHaveCount(0);
  const asked = (number: number) =>
    survey.getByRole("group", { name: `السؤال ${number}`, exact: true });
  const words = { name: "نص السؤال بالعربية" };
  await asked(1).getByRole("textbox", words).fill("أي جلسة أعجبتك؟");
  await lineIn(asked(1), "الخيار 1").fill("الذكاء الاصطناعي");
  await lineIn(asked(1), "الخيار 2").fill("الويب");
  await survey.getByRole("button", { name: "إضافة سؤال" }).click();
  await asked(2).getByRole("textbox", words).fill("قيّم الفعالية");
  await asked(2).getByRole("radio", { name: "تقييم من 1 إلى 5" }).check();
  await expect(lineIn(asked(2), "الخيار 1")).toHaveCount(0);
  await asked(2).getByRole("checkbox", { name: "سؤال مطلوب" }).uncheck();
  await addQuest(survey);
  await expect(questRow(page, "رأيك في الفعالية")).toBeVisible();

  const share = await newQuest(page, "share", "شارك الفعالية");
  await share.getByRole("textbox", { name: "الرسالة بالعربية" }).fill("أنا في الفعالية الآن!");
  const link = share.getByRole("textbox", { name: "الرابط" });
  await link.fill("example.com/fest");
  await pressAdd(share);
  await expect(link).toBeFocused();
  await expect(share.getByText(/^ابدأ الرابط بـ/)).toBeVisible();
  await link.fill("https://example.com/fest");
  await addQuest(share);
  await expect(questRow(page, "شارك الفعالية")).toBeVisible();

  // Opened again it has both questions, folded to their names.
  const saved = await openForm(page, "رأيك في الفعالية");
  await expect(saved.getByRole("group", { name: "السؤال 1", exact: true })).toBeVisible();
  const second = saved.getByRole("group", { name: "السؤال 2", exact: true });
  await second.locator("summary").first().click();
  await expect(second.getByRole("radio", { name: "تقييم من 1 إلى 5" })).toBeChecked();
  await expect(second.getByRole("checkbox", { name: "سؤال مطلوب" })).not.toBeChecked();
});
