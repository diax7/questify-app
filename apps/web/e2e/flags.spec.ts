import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore, pickFilter } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * The flagged-activity page (T-209), in Arabic: a player's row says that they are flagged, the owner pauses their
 * redemption there and goes on to the case, which opens with its evidence; the desk's hold on prizes, which names how many
 * it is about and asks before it is switched off, and closing the case without action; the page's heading in English.
 */
test("the owner reviews a flagged player, pauses redemption and clears the case", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const eventId = /\/events\/([0-9a-f-]{36})\/quests/.exec(page.url())?.[1];
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const name = `@lynx_${tag}`;
  const control = `http://127.0.0.1:${CONTROL_PORT}`;
  const live = await request.post(`${control}/event-status`, { data: { eventId, status: "live" } });
  expect(live.status()).toBe(204);
  const seeded = await request.post(`${control}/flagged`, {
    data: { eventId, usernames: [`lynx_${tag}`] },
  });
  expect(seeded.status()).toBe(204);

  await page.goto(page.url().replace(/\/quests$/, "/players"));
  const lynx = page.getByRole("listitem").filter({ hasText: name });
  await expect(lynx).toContainText("نشاط مريب");
  // The filter keeps those with an open case; the way to the case and the rest of the row work there too.
  await pickFilter(page, "نشاط مريب");
  await expect(page).toHaveURL(/\/players\?show=flagged$/);
  await expect(lynx).toBeVisible();
  await (await openMore(page, name)).getByRole("menuitem", { name: "إيقاف الاستبدال" }).click();
  const pause = page.getByRole("alertdialog", { name: /^إيقاف الاستبدال لـ/ });
  await expect(pause.getByRole("heading")).toContainText(name);
  await pause.getByRole("button", { name: "إيقاف الاستبدال" }).click();
  await expect(page.getByRole("status").filter({ hasText: "أُوقف الاستبدال لـ" })).toContainText(
    name,
  );
  await expect(lynx).toContainText("الاستبدال موقوف");

  // The way from the player to the case: the evidence shows at once.
  await (await openMore(page, name)).getByRole("menuitem", { name: "فتح الحالة" }).click();
  await expect(page).toHaveURL(/\/flags\?edit=/);
  const drawer = page.getByRole("dialog", { name });
  await expect(drawer).toContainText("مسح متتابع: 10 في وقت قصير");
  await expect(drawer).toContainText("الاستبدال موقوف");
  await expect(drawer.getByRole("list", { name: "الدليل" })).toContainText("الأسد 1");
  // Taking points back works on the player's record, which unfolds here.
  await drawer.getByRole("button", { name: "إزالة نقاط" }).click();
  await expect(drawer.getByRole("heading", { name: "سجل النقاط" })).toBeVisible();
  await drawer.getByRole("button", { name: "إغلاق", exact: true }).click();
  await expect(drawer).toHaveCount(0);

  await expect(page.getByRole("heading", { name: "نشاط مريب", level: 1 })).toBeVisible();
  // Off lets those prizes go, so it asks first and Cancel leaves it on; on again is saved at once.
  const holding = "تعليق جوائز أصحاب النشاط المريب";
  const hold = page.getByRole("checkbox", { name: holding });
  await expect(hold).toBeChecked();
  await expect(page.getByRole("listitem").filter({ hasText: holding })).toContainText(
    "عددهم الآن: 1",
  );
  await hold.click();
  const letting = page.getByRole("alertdialog", { name: "إيقاف تعليق الجوائز؟" });
  await expect(letting).toContainText("عددهم الآن: 1");
  await letting.getByRole("button", { name: "إلغاء" }).click();
  await expect(letting).toHaveCount(0);
  await expect(hold).toBeChecked();
  await hold.click();
  await letting.getByRole("button", { name: "إيقاف التعليق" }).click();
  await expect(hold).not.toBeChecked();
  await expect(page.getByRole("status").filter({ hasText: "حُفظت" })).toBeVisible();
  await hold.click();
  await expect(letting).toHaveCount(0);
  await expect(hold).toBeChecked();

  await page.getByRole("button", { name: `مراجعة: ${name}` }).click();
  await drawer.getByRole("button", { name: "إغلاق دون إجراء" }).click();
  const clear = page.getByRole("alertdialog", { name: "إغلاق الحالة دون إجراء؟" });
  await clear.getByLabel("ملاحظة (اختيارية)").fill("يركض بسرعة");
  await clear.getByRole("button", { name: "إغلاق دون إجراء" }).click();
  await expect(page.getByRole("status").filter({ hasText: "أُغلقت الحالة" })).toBeVisible();
  await expect(page.getByText("لا شيء بانتظارك")).toBeVisible();
  await expect(page.getByRole("heading", { name: "نشاط مريب", level: 1 })).toBeFocused();

  await page.getByRole("button", { name: "مغلقة", exact: true }).click();
  await expect(page).toHaveURL(/\/flags\?show=closed$/);
  await expect(page.getByRole("listitem").filter({ hasText: name })).toContainText(
    "أُغلقت دون إجراء",
  );
  await page.getByRole("link", { name }).click();
  await expect(drawer).toContainText("ملاحظة: يركض بسرعة");
  await expect(drawer.getByRole("button", { name: "إغلاق دون إجراء" })).toHaveCount(0);

  await page.goto(page.url().replace("/ar/", "/en/").replace(/\?.*$/, ""));
  await expect(page.getByRole("heading", { name: "Flagged activity", level: 1 })).toBeVisible();
});
