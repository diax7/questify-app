import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore, openTab } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * The event's players page (T-208) and its exclusion list, in both languages: the owner bans a player from the row's menu
 * and lifts the ban, brings more of the list, looks somebody up by name, and adds to the list and takes off it again.
 */
test("the owner bans a player and keeps the exclusion list", async ({ page, request }, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const eventId = /\/events\/([0-9a-f-]{36})\/quests/.exec(page.url())?.[1];
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const name = `@falcon_${tag}`;
  // 52 players: two more than a page of the list, which begins with whoever joined last. Falcon and oryx join last, in
  // their own transaction, so they are on the first page (one statement gives every row the same join time).
  for (const usernames of [
    Array.from({ length: 50 }, (_, i) => `ibex${i}_${tag}`),
    [`falcon_${tag}`, `oryx_${tag}`],
  ]) {
    const seeded = await request.post(`http://127.0.0.1:${CONTROL_PORT}/players`, {
      data: { eventId, usernames },
    });
    expect(seeded.status()).toBe(204);
  }

  await page.goto(page.url().replace(/\/quests$/, "/players"));
  await expect(page.getByRole("heading", { name: "اللاعبون", level: 1 })).toBeVisible();
  const said = (text: string) => page.getByRole("status").filter({ hasText: text });
  const rows = page.getByRole("listitem").filter({ hasText: "@" });
  const falcon = rows.filter({ hasText: name });
  await (await openMore(page, name)).getByRole("menuitem", { name: "حظر" }).click();
  const ban = page.getByRole("alertdialog", { name: /^حظر / });
  await expect(ban.getByRole("heading")).toContainText(name);
  await page.keyboard.press("Escape");
  await expect(ban).toHaveCount(0);
  await expect(page.getByRole("button", { name: `إجراءات أخرى: ${name}` })).toBeFocused();
  await (await openMore(page, name)).getByRole("menuitem", { name: "حظر" }).click();
  await ban.getByRole("button", { name: "حظر" }).click();
  await expect(said("حُظر")).toContainText(name);
  await expect(falcon).toContainText("محظور");
  await page.reload();
  await expect(falcon).toContainText("محظور");

  await expect(rows).toHaveCount(50);
  await page.getByRole("button", { name: "المزيد", exact: true }).click();
  await expect(rows).toHaveCount(52);
  // The first of the new rows takes the focus, as the button is gone.
  await expect(rows.nth(50).getByRole("link")).toBeFocused();

  // The search looks through everybody while it is typed, and a name never goes into the address.
  const search = page.getByRole("searchbox", { name: "ابحث باسم المستخدم" });
  await search.fill(`ORYX_${tag}`);
  await expect(rows).toHaveCount(1);
  expect(page.url().toLowerCase()).not.toContain("oryx");
  await search.fill(`nobody_${tag}`);
  await expect(page.getByText("لا نتائج")).toBeVisible();
  await page.getByRole("button", { name: "إزالة عوامل التصفية" }).click();
  await expect(search).toHaveValue("");
  await expect(falcon).toBeVisible();

  await openTab(page, "قائمة الاستبعاد");
  await expect(page.getByRole("heading", { name: "قائمة الاستبعاد", level: 1 })).toBeVisible();
  await expect(page.getByText("الجميع في الترتيب")).toBeVisible();
  const add = page.getByRole("main").getByRole("button", { name: "إضافة", exact: true }).first();
  const drawer = page.getByRole("dialog", { name: "قائمة الاستبعاد" });
  await add.click();
  await drawer.getByRole("button", { name: "إضافة", exact: true }).click();
  await expect(drawer.getByText("أدخل رقم الجوال")).toBeVisible();
  await expect(drawer.getByRole("textbox", { name: "رقم جوال" })).toBeFocused();
  await drawer.getByRole("textbox", { name: "رقم جوال" }).fill("055 123 4567");
  await drawer.getByRole("button", { name: "إضافة", exact: true }).click();
  await expect(said("حُفظت")).toBeVisible();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole("listitem").filter({ hasText: "•••• 4567" })).toBeVisible();
  await expect(page.getByText("1 من 500")).toBeVisible();

  await add.click();
  await drawer.getByRole("radio", { name: "نطاق بريد" }).check();
  await drawer.getByRole("textbox", { name: "نطاق بريد" }).fill("not a domain");
  await drawer.getByRole("button", { name: "إضافة", exact: true }).click();
  await expect(
    drawer.getByText("أدخل رقم جوال سعوديًا أو نطاق بريد مثل company.com."),
  ).toBeVisible();
  await drawer.getByRole("textbox", { name: "نطاق بريد" }).fill("sponsor.sa");
  await drawer.getByRole("button", { name: "إضافة", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText("2 من 500")).toBeVisible();

  await (await openMore(page, "•••• 4567")).getByRole("menuitem", { name: "إزالة" }).click();
  const removing = page.getByRole("alertdialog");
  await expect(removing).toContainText("يظهر هذا الرقم أو النطاق في الترتيب من جديد.");
  await removing.getByRole("button", { name: "إلغاء" }).click();
  await expect(removing).toHaveCount(0);
  await expect(page.getByText("2 من 500")).toBeVisible();
  await (await openMore(page, "•••• 4567")).getByRole("menuitem", { name: "إزالة" }).click();
  await removing.getByRole("button", { name: "إزالة" }).click();
  await expect(said("أُزيل من القائمة")).toBeVisible();
  await expect(page.getByText("1 من 500")).toBeVisible();

  await page.goto(page.url().replace("/ar/", "/en/"));
  await expect(page.getByRole("heading", { name: "Exclusion list", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await openTab(page, "Players");
  await expect(falcon).toContainText("Banned");
  await (await openMore(page, name)).getByRole("menuitem", { name: "Lift the ban" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Lift the ban" }).click();
  await expect(said("can play again")).toContainText(name);
  await expect(falcon).not.toContainText("Banned");
});
