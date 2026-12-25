import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openFromMenu } from "#e2e/nav.ts";
import { WEB_ORIGIN } from "#e2e/paths.ts";

const ORIGIN = WEB_ORIGIN;

/** Calls the API as the signed-in organizer through the web origin, as the future assistant will. */
async function api(page: Page, method: "GET" | "POST", path: string, data?: object) {
  const response = await page.request.fetch(path, {
    method,
    headers: { origin: ORIGIN, "idempotency-key": crypto.randomUUID() },
    ...(data === undefined ? {} : { data }),
  });
  expect(response.status(), `${method} ${path}`).toBeLessThan(300);
  return (await response.json()) as Record<string, any>;
}

/**
 * History (FR-1029) and the prepared changes on it (T-604b, FR-1034, FR-1035), in Arabic: a set made through the API lists
 * each change with what it is now and what it becomes, marks one that cannot work as invalid, applies only the ticked ones
 * after a confirmation that lists them, and closes without applying the rest; the history then says what is different.
 */
test("reviews prepared changes, applies the ticked ones, closes the rest and shows it all in the history", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const url = /organizers\/([0-9a-f-]{36})\/events\/([0-9a-f-]{36})/.exec(page.url());
  const base = `/v1/organizers/${url?.[1]}/events/${url?.[2]}`;
  const builder = await api(page, "GET", `${base}/quests`);
  const category = builder["categories"][0].id as string;
  const made = await api(page, "POST", `${base}/quests`, {
    categoryId: category,
    type: "scan_qr",
    title: { ar: "الصقر", en: "Falcon" },
    points: 40,
  });
  const quest = made["quest"].id as string;
  await api(page, "POST", `${base}/change-sets`, {
    items: [
      { op: "edit", target: "quest", targetId: quest, body: { points: 90 } },
      {
        op: "add",
        target: "quest",
        body: {
          categoryId: category,
          type: "scan_qr",
          title: { ar: "القاعة", en: "Hall" },
          points: 10,
        },
      },
      { op: "edit", target: "quest", targetId: crypto.randomUUID(), body: { points: 5 } },
    ],
  });

  await page.goto(page.url().replace(/\/quests$/, ""));
  await openFromMenu(page, "سجل التغييرات");
  await expect(page.getByRole("heading", { name: "سجل التغييرات", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /^تغييرات مُعدّة/ }).click();
  await page.getByRole("main").getByRole("link", { name: "التغييرات: 3" }).click();

  const review = page.getByRole("dialog", { name: "التغييرات: 3" });
  const items = review.getByRole("listitem");
  const edit = items.filter({ hasText: "الصقر" });
  await expect(edit).toContainText("الآن: 40");
  await expect(edit).toContainText("الجديد: 90");
  await expect(edit.getByRole("checkbox")).toBeChecked();
  await expect(items.filter({ hasText: "القاعة" })).toContainText("10");
  const invalid = items.filter({ hasText: "غير صالح" });
  await expect(invalid).toHaveCount(1);
  await expect(invalid.getByRole("checkbox")).toHaveCount(0);
  await expect(review.getByText("المحدد: 2")).toBeVisible();

  await page.getByRole("button", { name: "تطبيق المحدد" }).click();
  const asking = page.getByRole("alertdialog");
  await expect(asking).toContainText("تطبيق التغييرات المحددة؟");
  await expect(asking).toContainText("الجديد: 90");
  await asking.getByRole("button", { name: "إلغاء" }).click();
  const unchanged = await api(page, "GET", `${base}/quests`);
  expect(unchanged["categories"][0].quests.map((one: { points: number }) => one.points)).toEqual([
    40,
  ]);

  await page.getByRole("button", { name: "تطبيق المحدد" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "تطبيق", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "طُبّق: 2" })).toBeVisible();
  await expect(items.filter({ hasText: "طُبّق" })).toHaveCount(2);
  const applied = await api(page, "GET", `${base}/quests`);
  expect(applied["categories"][0].quests.map((one: { points: number }) => one.points)).toEqual([
    90, 10,
  ]);

  await review.getByRole("button", { name: /^إجراءات أخرى/ }).click();
  await page.getByRole("menuitem", { name: "إغلاق دون تطبيق" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "إغلاق", exact: true }).click();
  await expect(review).toBeHidden();
  await expect(page.getByRole("main").getByRole("listitem")).toContainText("مغلقة");

  // The history has the change with both values and who made it, in either language.
  await page.getByRole("button", { name: "سجل التغييرات" }).click();
  await expect(page.getByRole("main").getByText(/من .*40.* إلى .*90/)).toBeVisible();
  await page.goto(page.url().replace("/ar/", "/en/"));
  await expect(page.getByRole("heading", { name: "History", level: 1 })).toBeVisible();
  const changed = page.getByRole("main").getByRole("listitem").filter({ hasText: "Falcon" });
  const edited = changed.filter({ hasText: /from .*40.* to .*90/ });
  await expect(edited).toBeVisible();
  await expect(edited).toContainText("@");

  // Prepared changes that cannot be read say so in their own view, and are there after another try.
  const main = page.getByRole("main");
  await page.route(`**${base}/change-sets`, (route) => route.fulfill({ status: 500, json: {} }));
  await page.goto(`${page.url().replace(/\?.*$/, "")}?view=prepared`);
  const again = main.getByRole("button", { name: "Try again" });
  await expect(again).toBeVisible();
  await page.unroute(`**${base}/change-sets`);
  await again.click();
  await expect(main.getByRole("listitem")).toContainText("Closed");
});
