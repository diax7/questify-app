import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openFromMenu, openMore } from "#e2e/nav.ts";
import { eventOf, openRehearsal } from "#e2e/new-event.ts";
import {
  MORE_OPTIONS,
  PLACE_TIME,
  addQuest,
  newQuest,
  openFold,
  questRow,
} from "#e2e/quest-form.ts";

/**
 * Flash quests and double points on the dashboard (T-307), in Arabic: a flash quest saved as a draft, launched during
 * the rehearsal after a confirmation with its minutes, shown running, then ended; the event's two switches; and a boost
 * made on the Double points page in a drawer, listed as scheduled, edited there and deleted after a confirmation.
 */
test("launches and ends a flash quest, and builds, edits and deletes a boost", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  let boostReads = 0;
  page.on("request", (request) => {
    if (request.method() === "GET" && request.url().endsWith("/boosts")) {
      boostReads += 1;
    }
  });
  await openBuilder(page, info.project.name);
  const builder = page.url();
  // In a rehearsal a flash quest can be launched before go-live (FR-1721).
  await openRehearsal(page, eventOf(page));
  const event = builder.replace(/\/quests$/, "");
  await page.goto(`${event}/features`);
  await expect(page.getByLabel("تشغيل مهام بوقت محدود في الفعالية")).toBeChecked();
  await expect(page.getByLabel("تشغيل النقاط المضاعفة في الفعالية")).toBeChecked();
  await page.goto(builder);

  const form = await newQuest(page, "scan_qr", "الصقر الذهبي");
  await openFold(form, MORE_OPTIONS);
  const visible = form.getByRole("checkbox", { name: "الظهور في التطبيق" });
  await expect(visible).toBeVisible();
  await openFold(form, PLACE_TIME);
  await form.getByRole("checkbox", { name: "مهمة بوقت محدود" }).check();
  await expect(form.getByText(/^الظهور بين وقتي البدء والانتهاء فقط/)).toBeAttached();
  // Players see it by its clock, so there is nothing else to switch.
  await expect(visible).toHaveCount(0);
  await addQuest(form);

  const flash = questRow(page, "الصقر الذهبي");
  await expect(flash.getByText("بوقت محدود · بانتظار الإطلاق", { exact: true })).toBeVisible();
  await flash.getByRole("button", { name: "إطلاق الآن" }).click();
  const launch = page.getByRole("alertdialog");
  await expect(launch).toContainText("الإطلاق مرة واحدة فقط.");
  await launch.getByLabel("المدة بالدقائق (1 إلى 1,440)").fill("20");
  await launch.getByRole("button", { name: "إطلاق الآن" }).click();
  await expect(flash.getByText(/^بوقت محدود · حتى /)).toBeVisible();

  await flash.getByRole("button", { name: "إنهاء الآن" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "إنهاء الآن" }).click();
  await expect(flash.getByText("بوقت محدود · انتهت المدة", { exact: true })).toBeVisible();
  await expect(flash.getByRole("button", { name: "إطلاق الآن" })).toHaveCount(0);

  await page.goto(event);
  await openFromMenu(page, "النقاط المضاعفة");
  await expect(page.getByRole("heading", { name: "النقاط المضاعفة", level: 1 })).toBeVisible();
  await expect(page.getByText("لا مضاعفات بعد")).toBeVisible();
  const said = (text: string) => page.getByRole("status").filter({ hasText: text });
  await page.getByRole("main").getByRole("button", { name: "بدء مضاعفة" }).first().click();
  const starting = page.getByRole("dialog", { name: "النقاط المضاعفة" });
  await starting.getByRole("radio", { name: "في موعد محدد" }).check();
  await starting.getByRole("button", { name: "بدء مضاعفة" }).click();
  await expect(starting.getByText("اختر وقتًا من الآن حتى نهاية الفعالية")).toBeVisible();
  await starting.getByLabel("تبدأ", { exact: true }).fill("2030-11-01T10:00");
  await starting.getByLabel("المدة بالدقائق").fill("30");
  await starting.getByRole("button", { name: "بدء مضاعفة" }).click();
  await expect(said("حُفظت المضاعفة.")).toBeVisible();
  await expect(starting).toHaveCount(0);

  const boost = page.getByRole("listitem").filter({ hasText: "مجدولة" });
  await expect(boost).toContainText("10:00");
  await expect(boost).toContainText("10:30");
  await boost.getByRole("link").click();
  const changing = page.getByRole("dialog");
  await changing.getByLabel("المدة بالدقائق").fill("45");
  await changing.getByRole("button", { name: "حفظ" }).click();
  await expect(changing).toHaveCount(0);
  await expect(boost).toContainText("10:45");

  await (await openMore(page)).getByRole("menuitem", { name: "حذف" }).click();
  await page
    .getByRole("alertdialog", { name: "حذف المضاعفة؟" })
    .getByRole("button", { name: "حذف" })
    .click();
  await expect(said("حُذفت المضاعفة.")).toBeVisible();
  await expect(page.getByText("لا مضاعفات بعد")).toBeVisible();
  // The page reads its list on open, after each change and every half minute, never in a loop (it once sent thousands).
  expect(boostReads).toBeLessThan(20);
});
