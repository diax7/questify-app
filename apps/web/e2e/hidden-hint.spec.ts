import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { eventOf, makeCategory, openRehearsal } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";
import { MORE_OPTIONS, categoryRow, openFold, openForm, save } from "#e2e/quest-form.ts";

/**
 * The hint on a hidden category (T-501g, FR-238), in Arabic: only a hidden category's menu has it, a rehearsal with no
 * account has no one to tell, the confirmation counts the members who would be told, a press tells them (the push
 * worker's fan-out runs in the e2e server), and the next press finds no one left.
 */
test("sends a hidden category's hint after a confirmation that counts the members", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const event = eventOf(page);
  const { eventId } = event;
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const control = `http://127.0.0.1:${CONTROL_PORT}`;

  const garden = "الحديقة السرية";
  const hintIn = async (category: string) =>
    (await openMore(page, category)).getByRole("menuitem", { name: "إرسال تلميح" });
  const nobody = page.getByRole("status").filter({ hasText: "لا أحد لإبلاغه الآن" });
  await openRehearsal(page, event);
  await makeCategory(page, event, { ar: garden });
  await page.reload();
  await expect(await hintIn(garden)).toHaveCount(0);
  await page.keyboard.press("Escape");
  const form = await openForm(page, garden);
  await openFold(form, MORE_OPTIONS);
  await form.getByRole("checkbox", { name: "الإخفاء حتى الاكتشاف" }).check();
  await save(form);
  const badge = categoryRow(page, garden).getByText("إخفاء حتى الاكتشاف", { exact: true });
  await expect(badge).toBeVisible();
  // The shown category beside it never gets it.
  await expect(await hintIn("عام")).toHaveCount(0);
  await page.keyboard.press("Escape");

  // The draft event's rehearsal is open but has no account yet: there is no one to tell, and no dialog.
  await (await hintIn(garden)).click();
  await expect(nobody).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  const seeded = await request.post(`${control}/players`, {
    data: { eventId, usernames: [`falcon_${tag}`, `oryx_${tag}`] },
  });
  expect(seeded.status()).toBe(204);
  const live = await request.post(`${control}/event-status`, { data: { eventId, status: "live" } });
  expect(live.status()).toBe(204);
  await page.reload();

  await (await hintIn(garden)).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("heading", { name: "إرسال التلميح؟" })).toBeFocused();
  await expect(dialog).toContainText("سيصل التلميح بإشعار إلى 2 ممن انضموا إلى الفعالية");
  await expect(dialog).toContainText("ومن ينضم لاحقًا لا يراه إلا بمسح الرمز السري.");
  await dialog.getByRole("button", { name: "إلغاء" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: `إجراءات أخرى: ${garden}` })).toBeFocused();

  await (await hintIn(garden)).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "إرسال التلميح" }).click();
  await expect(page.getByRole("status").filter({ hasText: "التلميح في الطريق." })).toBeVisible();

  // The fan-out tells both members and reveals the category to them; the next count finds no one left.
  await expect(async () => {
    await (await hintIn(garden)).click();
    await expect(nobody).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});
