import { expect, test, type Locator } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import {
  MORE_OPTIONS,
  addQuest,
  lineIn,
  newQuest,
  openFold,
  openForm,
  questRow,
} from "#e2e/quest-form.ts";

/**
 * Vote and quiz quests in the builder (T-302), in Arabic: a vote's own options, a quiz with a timer and its right
 * answer, neither offering "more than once", and the vote's counts behind its own menu.
 */
/** The round button that makes one answer of a quiz the right one. */
const rightOf = (form: Locator, line: string): Locator =>
  form
    .getByRole("group", { name: line, exact: true })
    .getByRole("radio", { name: "الإجابة الصحيحة" });

test("builds a vote and a quiz, each played once", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);

  const vote = await newQuest(page, "vote", "أفضل جناح");
  await openFold(vote, MORE_OPTIONS);
  await expect(vote.getByRole("checkbox", { name: "الظهور في التطبيق" })).toBeVisible();
  await expect(vote.getByRole("textbox", { name: /^أقصى عدد مرات/ })).toHaveCount(0);
  await lineIn(vote, "الخيار 1").fill("الروبوتات");
  await lineIn(vote, "الخيار 2").fill("الفضاء");
  await vote.getByRole("button", { name: "إضافة خيار" }).click();
  await expect(lineIn(vote, "الخيار 3")).toBeFocused();
  await lineIn(vote, "الخيار 3").fill("المحيطات");
  await vote.getByRole("button", { name: "حذف الخيار 3" }).click();
  await expect(lineIn(vote, "الخيار 3")).toHaveCount(0);
  await addQuest(vote);
  await expect(questRow(page, "أفضل جناح")).toBeVisible();

  const quiz = await newQuest(page, "quiz", "اختبار التاريخ");
  await quiz.getByRole("textbox", { name: "نص السؤال بالعربية" }).fill("متى تأسست الدرعية؟");
  await lineIn(quiz, "الخيار 1").fill("1902");
  await lineIn(quiz, "الخيار 2").fill("1727");
  await rightOf(quiz, "الخيار 2").check();
  await expect(rightOf(quiz, "الخيار 1")).not.toBeChecked();
  await quiz.getByRole("textbox", { name: "الثواني لكل سؤال" }).fill("30");
  await addQuest(quiz);
  await expect(questRow(page, "اختبار التاريخ")).toBeVisible();

  const again = await openForm(page, "اختبار التاريخ");
  await expect(rightOf(again, "الخيار 2")).toBeChecked();
  await expect(again.getByRole("textbox", { name: "الثواني لكل سؤال" })).toHaveValue("30");
  await page.keyboard.press("Escape");
  await expect(again).toHaveCount(0);

  await expect(lineIn(await openForm(page, "أفضل جناح"), "الخيار 2")).toHaveValue("الفضاء");
  await page.keyboard.press("Escape");
  await (await openMore(page, "أفضل جناح")).getByRole("menuitem", { name: "الأصوات" }).click();
  await expect(page.getByRole("dialog").getByText("عدد المصوّتين: 0")).toBeVisible();
});
