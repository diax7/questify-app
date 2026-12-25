import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * Points by hand (T-207) on a live event: the owner gives points to one player from their record and takes them back, sets
 * the limits, finds one person by name, gives the same to a pasted list after one question that says who gets it, and
 * reads the history, in both languages.
 */
test("the owner gives points, takes them back and gives them to a list", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const eventId = /\/events\/([0-9a-f-]{36})\/quests/.exec(page.url())?.[1];
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const [falcon, oryx] = [`@falcon_${tag}`, `@oryx_${tag}`];
  const control = `http://127.0.0.1:${CONTROL_PORT}`;
  const seeded = await request.post(`${control}/players`, {
    data: { eventId, usernames: [`falcon_${tag}`, `oryx_${tag}`] },
  });
  expect(seeded.status()).toBe(204);
  const live = await request.post(`${control}/event-status`, { data: { eventId, status: "live" } });
  expect(live.status()).toBe(204);

  await page.goto(page.url().replace(/\/quests$/, "/players"));
  const said = (text: string) => page.getByRole("status").filter({ hasText: text });
  await page.getByRole("link", { name: falcon }).click();
  const player = page.getByRole("dialog", { name: falcon, exact: true });
  await expect(player.getByText("لا شيء في السجل بعد")).toBeVisible();
  await player.getByRole("button", { name: "منح النقاط" }).click();
  const form = page.getByRole("dialog", { name: /^منح .* نقاطًا$/ });
  const give = form.getByRole("button", { name: "منح النقاط" });
  await give.click();
  // A press on an empty form says what is missing, under each field.
  await expect(form.getByText("أدخل رقمًا من 1 إلى 100,000")).toBeVisible();
  await expect(form.getByText("اكتب السبب")).toBeVisible();
  await expect(form.getByLabel("عدد النقاط")).toBeFocused();
  await form.getByLabel("عدد النقاط").fill("50");
  await form.getByRole("textbox", { name: "السبب" }).fill("ساعد في تنظيم الطابور");
  await give.click();
  const confirm = page.getByRole("alertdialog", { name: "تأكيد المنح" });
  await expect(confirm).toContainText(falcon);
  await expect(confirm).toContainText("على 50. السبب: ساعد في تنظيم الطابور");
  await confirm.getByRole("button", { name: "منح النقاط" }).click();
  await expect(said("50. حُفظ السبب.")).toContainText(falcon);
  await expect(form).toHaveCount(0);
  const record = player.getByRole("list", { name: "سجل النقاط" });
  await expect(record).toContainText("ساعد في تنظيم الطابور");

  await (await openMore(page, "منح يدوي")).getByRole("menuitem", { name: "إزالة" }).click();
  const removal = page.getByRole("alertdialog", { name: /^إزالة 50 من / });
  await expect(removal.getByRole("heading")).toContainText(falcon);
  await removal.getByRole("button", { name: "إزالة" }).click();
  await expect(removal.getByText("اكتب السبب")).toBeVisible();
  await removal.getByRole("textbox", { name: "السبب" }).fill("منح بالخطأ");
  await removal.getByRole("button", { name: "إزالة" }).click();
  await expect(said("أُزيلت النقاط. حُفظ السبب.")).toBeVisible();
  await expect(record).toContainText("إزالة نقاط");
  await expect(record.getByRole("listitem").filter({ hasText: "الطابور" })).toContainText("أُزيلت");
  // What was taken back cannot be taken back again; its menu is gone, so the player's name has the focus.
  await expect(record.getByRole("button")).toHaveCount(0);
  await expect(player.getByRole("heading", { name: falcon })).toBeFocused();

  await page.goto(page.url().replace(/\/players.*$/, "/awards"));
  await expect(page.getByRole("heading", { name: "النقاط الممنوحة", level: 1 })).toBeVisible();
  const menu = await openMore(page, "النقاط الممنوحة");
  await menu.getByRole("menuitem", { name: "حدود المنح اليدوي" }).click();
  const limits = page.getByRole("dialog", { name: "حدود المنح اليدوي" });
  await limits.getByRole("textbox", { name: "الحد للمنح الواحد" }).fill("100");
  await limits.getByRole("textbox", { name: "الحد اليومي لكل شخص" }).fill("50");
  await limits.getByRole("button", { name: "حفظ" }).click();
  await expect(limits.getByText("الحد اليومي يجب ألا يقل عن حد المنح الواحد.")).toBeVisible();
  await limits.getByRole("textbox", { name: "الحد اليومي لكل شخص" }).fill("400");
  await limits.getByRole("button", { name: "حفظ" }).click();
  await expect(said("حُفظت")).toBeVisible();
  await expect(limits).toHaveCount(0);

  await page.getByRole("main").getByRole("button", { name: "منح النقاط" }).click();
  const many = page.getByRole("dialog", { name: "منح النقاط" });
  // One person is found by the start of a username; Enter takes the one with exactly this name, and the focus goes along.
  const search = many.getByRole("searchbox", { name: "ابحث باسم المستخدم" });
  await search.fill(`oryx_${tag}`);
  await expect(many.getByRole("button", { name: oryx })).toBeVisible();
  await search.press("Enter");
  const other = many.getByRole("button", { name: "تغيير" });
  await expect(other).toBeFocused();
  await expect(other).toHaveAccessibleDescription(new RegExp(oryx));
  await other.press("Enter");
  await expect(search).toBeFocused();
  await many.getByRole("combobox", { name: "لمن؟" }).selectOption({ label: "قائمة" });
  await many
    .getByRole("textbox", { name: "أسماء المستخدمين أو أرقام الجوال، واحد في كل سطر" })
    .fill(`falcon_${tag}\n@ORYX_${tag}\nnobody_${tag}`);
  await many.getByLabel("عدد النقاط").fill("25");
  await many.getByRole("textbox", { name: "السبب" }).fill("فريق الفائزين في الورشة");
  await many.getByRole("button", { name: "منح النقاط" }).click();
  await expect(confirm).toContainText(
    "العدد: 2. يحصل كل منهم على 25. السبب: فريق الفائزين في الورشة",
  );
  await expect(confirm.getByText("غير موجودين:")).toContainText(`nobody_${tag}`);
  await confirm.getByRole("button", { name: "منح النقاط" }).click();
  await expect(said("حصل على النقاط: 2. تُخطّي: 0.")).toBeVisible();

  const report = page.getByRole("listitem");
  await expect(report.filter({ hasText: "منح جماعي" })).toHaveCount(2);
  await expect(report.filter({ hasText: "منح بالخطأ" })).toContainText("إزالة نقاط");
  await expect(report.filter({ hasText: "ساعد في تنظيم الطابور" })).toContainText("أُزيلت");

  await page.goto(page.url().replace("/ar/", "/en/"));
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("heading", { name: "Points given", level: 1 })).toBeVisible();
  await expect(report.filter({ hasText: oryx }).filter({ hasText: "Bulk award" })).toContainText(
    "+25",
  );
});
