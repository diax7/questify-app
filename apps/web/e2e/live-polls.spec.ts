import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { eventOf, openRehearsal } from "#e2e/new-event.ts";
import {
  MORE_OPTIONS,
  PLACE_TIME,
  addQuest,
  lineIn,
  newQuest,
  openFold,
  openForm,
  questRow,
} from "#e2e/quest-form.ts";

/**
 * A live poll in the builder (T-306), in Arabic: Live poll ticked takes away what it does by itself, a flash too, the poll
 * is saved as a draft, sent during the rehearsal after a confirmation, shown open with its counts, then closed after
 * another.
 */
test("builds a live poll, sends it during the rehearsal, and closes it", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  // In a rehearsal a poll can be sent before go-live (FR-1721).
  await openRehearsal(page, eventOf(page));
  const TITLE = "المحاضرة التالية";
  const minutes = { name: "مدة التصويت بالدقائق" };

  const form = await newQuest(page, "vote", TITLE);
  await lineIn(form, "الخيار 1").fill("الذكاء الاصطناعي");
  await lineIn(form, "الخيار 2").fill("الفضاء");
  await openFold(form, MORE_OPTIONS);
  const visible = form.getByRole("checkbox", { name: "الظهور في التطبيق" });
  await expect(visible).toBeVisible();
  await openFold(form, PLACE_TIME);
  const flash = form.getByRole("checkbox", { name: "مهمة بوقت محدود" });
  await flash.check();
  const live = form.getByRole("checkbox", { name: "تصويت مباشر" });
  await live.check();
  await expect(flash).toHaveCount(0);
  // A tick that is taken back leaves the flash quest it was.
  await live.uncheck();
  await expect(flash).toBeChecked();
  await live.check();
  await expect(visible).toHaveCount(0);
  await expect(form.getByText("اجعل التصويت على الأفكار، لا على مظهر أحد.")).toBeAttached();
  await form.getByRole("radio", { name: "عدة اختيارات" }).check();
  await form.getByRole("radio", { name: "عند إغلاق التصويت" }).check();
  await form.getByRole("textbox", minutes).fill("10");
  await addQuest(form);

  const poll = questRow(page, TITLE);
  await expect(poll.getByText("تصويت · لم يُرسل", { exact: true })).toBeVisible();
  // It has a clock of its own, so nothing offers to show it.
  const menu = await openMore(page, TITLE);
  await expect(menu.getByRole("menuitem", { name: "الأصوات" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: /^(إظهار|إخفاء)$/ })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await poll.getByRole("button", { name: `إرسال الآن: ${TITLE}` }).click();
  const asks = page.getByRole("alertdialog");
  await expect(asks).toContainText("المدة بالدقائق: 10");
  await asks.getByRole("button", { name: "إرسال الآن" }).click();
  await expect(poll.getByText(/^تصويت مباشر · حتى /)).toBeVisible();
  await (await openMore(page, TITLE)).getByRole("menuitem", { name: "الأصوات" }).click();
  const votes = page.getByRole("dialog", { name: TITLE });
  await expect(votes.getByText("عدد المصوّتين: 0")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(votes).toHaveCount(0);

  const close = poll.getByRole("button", { name: `إغلاق الآن: ${TITLE}` });
  await close.click();
  await asks.getByRole("button", { name: "إغلاق الآن" }).click();
  await expect(poll.getByText("تصويت · مغلق", { exact: true })).toBeVisible();
  await expect(close).toHaveCount(0);

  // What everybody voted by stays, and the info buttons beside it say why.
  const sent = await openForm(page, TITLE);
  await expect(sent.getByRole("textbox", minutes)).toBeDisabled();
  await expect(sent.getByRole("radio", { name: "عدة اختيارات" })).toBeDisabled();
  const why = sent.getByText("أُرسل التصويت، فلا يتغيّر عدد الاختيارات ولا المدة.");
  await expect(why.first()).toBeAttached();
});
