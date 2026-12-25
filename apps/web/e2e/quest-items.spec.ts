import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { eventOf, makeQuest } from "#e2e/new-event.ts";
import { WEB_ORIGIN } from "#e2e/paths.ts";

/** The event's one item comes with a new quest and with finishing the first stage: the forms of the trail choose it. */
async function giveWith(page: Page, title: string): Promise<void> {
  const event = eventOf(page);
  const api = `/v1/organizers/${event.organizerId}/events/${event.eventId}`;
  const read = async (path: string) => (await page.request.get(`${api}${path}`)).json();
  const { items } = (await read("/quest-items")) as { items: { id: string }[] };
  const itemId = items[0]?.id;
  await makeQuest(page, event, { ar: title }, { itemId });
  const { categories } = (await read("/quests")) as { categories: { id: string }[] };
  const given = await page.request.patch(`${api}/categories/${categories[0]?.id}`, {
    data: { itemId },
    headers: { origin: WEB_ORIGIN },
  });
  expect(given.status(), await given.text()).toBeLessThan(300);
}

/**
 * Quest items (T-304d), in Arabic: the first item asks where the prize desk stands in the same form; it is given with a
 * quest and with finishing a stage. The organizer sees what gives it, with the way there, and cannot take it off the list
 * before.
 */
test("the organizer adds a quest item and gives it with a quest and a category", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const builderPage = page.url();
  const prizesPage = builderPage.replace(/\/quests$/, "/prizes");

  await page.goto(prizesPage);
  const items = page.getByRole("region", { name: /^هدايا (ال)?مهام$/ });
  await expect(items.getByText("لا هدايا بعد")).toBeVisible();
  await items.getByRole("button", { name: "إضافة هدية" }).click();
  const form = page.getByRole("dialog", { name: "هدية جديدة" });
  await form.getByLabel("الاسم بالعربية", { exact: true }).fill("قميص الفعالية");
  await form.getByLabel("الكمية").fill("5");
  await form.getByRole("button", { name: "إضافة هدية" }).click();
  await expect(form.getByText("اكتبه بالعربية أو الإنجليزية.")).toBeVisible();
  await expect(form.getByLabel("مكان المكتب بالعربية")).toHaveAttribute("aria-invalid", "true");
  await form.getByLabel("مكان المكتب بالعربية").fill("القاعة ب");
  await form.getByRole("button", { name: "إضافة هدية" }).click();
  await expect(form).toHaveCount(0);
  const row = items.getByRole("listitem").filter({ hasText: "قميص الفعالية" });
  await expect(row).toContainText("المتبقي: 5 من 5");
  await expect(row).toContainText("لم تُربط بأي مهمة أو فئة بعد");

  await giveWith(page, "ابحث عن الصقر");
  await page.goto(prizesPage);
  await expect(row).toContainText("تُمنح عند: ابحث عن الصقر، عام");
  await row.getByRole("button", { name: /^إجراءات أخرى/ }).click();
  await page.getByRole("menuitem", { name: "حذف" }).click();
  await expect(page.getByText("ما زالت تُمنح عند: ابحث عن الصقر، عام")).toBeVisible();
  const opened = page.getByRole("dialog", { name: "قميص الفعالية" });
  await expect(opened.getByRole("link", { name: "ابحث عن الصقر" })).toBeVisible();
  await opened.getByRole("link", { name: "عام" }).click();
  await expect(page.getByRole("dialog", { name: "عام" })).toBeVisible();
});
