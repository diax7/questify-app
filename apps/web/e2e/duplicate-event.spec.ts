import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";

/**
 * Copying an event (T-601, FR-1016), from its row in the list, from its own page and from a new event's first step: the
 * new event's fields start with the event's name marked as a copy and its hours, the copy is a new Draft with the new
 * times, and the original is unchanged. Arabic (right to left) and English, without a sideways scroll.
 */

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Opens the list of the builder's organizer, which holds one event, in this language. Returns its address. */
async function openList(page: Page, project: string, language: "ar" | "en"): Promise<string> {
  await openBuilder(page, project);
  const list = page.url().replace(/\/[0-9a-f-]{36}\/quests$/, "");
  const address = list.replace("/ar/", `/${language}/`);
  await page.goto(address);
  return address;
}

test("the owner copies an event into a new draft with new times, in Arabic and English", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const list = await openList(page, info.project.name, "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectNoSidewaysScroll(page);
  await (await openMore(page, "ملتقى نجد")).getByRole("menuitem", { name: "نسخ" }).click();
  await expect(page).toHaveURL(/\/new\?step=basics&copy=[0-9a-f-]{36}$/);

  const name = page.getByLabel("اسم الفعالية", { exact: true });
  await expect(name).toHaveValue("ملتقى نجد (نسخة)");
  await expect(page.getByLabel("تبدأ", { exact: true })).toHaveValue(/T09:00$/);
  await expect(page.getByLabel("تنتهي", { exact: true })).toHaveValue(/T17:00$/);
  // The zone, the kind and the place come along with the copy, so they are not asked about.
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  await page.getByRole("button", { name: "إضافة الإنجليزية" }).click();
  await page.getByLabel("الاسم بالإنجليزية", { exact: true }).fill("Najd Meetup 2");
  await page.getByLabel("تبدأ", { exact: true }).fill("2031-03-01T09:00");
  await page.getByLabel("تنتهي", { exact: true }).fill("2031-03-01T17:00");
  await page.getByRole("button", { name: "إنشاء الفعالية" }).click();

  // A copy has the look of its original, so it opens at once.
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "ملتقى نجد (نسخة)", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "لم تُفعَّل بعد" })).toBeVisible();
  await page.goto(`${page.url()}/details`);
  await expect(page.getByLabel("تبدأ", { exact: true })).toHaveValue("2031-03-01T09:00");

  await page.goto(list);
  await expect(page.getByRole("link", { name: "ملتقى نجد (نسخة)" })).toBeVisible();
  await page.getByRole("link", { name: "ملتقى نجد", exact: true }).click();
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
  await page.goto(`${page.url()}/details`);
  await expect(page.getByLabel("تبدأ", { exact: true })).toHaveValue("2030-11-01T09:00");

  await page.goto(list.replace("/ar/", "/en/"));
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("link", { name: "Najd Meetup 2" })).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("a wrong time is said under its field, and the corrected one makes the copy", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const list = await openList(page, info.project.name, "en");
  await page.getByRole("link", { name: "ملتقى نجد", exact: true }).click();
  await expect(page.getByRole("heading", { name: "ملتقى نجد", level: 1 })).toBeVisible();
  await (await openMore(page, "ملتقى نجد")).getByRole("menuitem", { name: "Copy" }).click();
  await expect(page).toHaveURL(/\/new\?step=basics&copy=[0-9a-f-]{36}$/);

  await page.getByLabel("Starts", { exact: true }).fill("2031-03-01T09:00");
  await page.getByLabel("Ends", { exact: true }).fill("2031-03-01T08:00");
  await page.getByRole("button", { name: "Create event" }).click();
  await expect(page.getByText("Make the end later than the start.")).toBeVisible();
  await expect(page.getByLabel("Ends", { exact: true })).toBeFocused();

  await page.getByLabel("Ends", { exact: true }).fill("2031-03-01T18:00");
  await page.getByRole("button", { name: "Create event" }).click();
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);

  await page.goto(list);
  await expect(page.getByRole("button", { name: /^More actions/ })).toHaveCount(2);
});

test("a new event's first step offers the organizer's events to copy", async ({ page }, info) => {
  test.setTimeout(120_000);
  const list = await openList(page, info.project.name, "en");
  await page.goto(`${list}/new`);
  await page.getByRole("link", { name: "Copy an event" }).click();
  await expect(page).toHaveURL(/\/new\?step=copy$/);
  await page.getByRole("link", { name: "ملتقى نجد" }).click();
  await expect(page).toHaveURL(/\/new\?step=basics&copy=[0-9a-f-]{36}$/);
  await expect(page.getByLabel("Starts", { exact: true })).toHaveValue(/T09:00$/);
  await expectNoSidewaysScroll(page);
});
