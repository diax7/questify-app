import { expect, test } from "@playwright/test";
import { asksAs, type Asked } from "#e2e/asks.ts";
import { openBuilder } from "#e2e/builder.ts";
import { openFromMenu } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

const prize = (n: number): Asked => ({ kind: "prize", text: `الجائزة ${n} لم تصل` });

/**
 * The owner's Inbox (T-616, OD-44), in Arabic: everything that waits stands in one queue, kind by kind under a heading
 * with its number, a request is answered in two presses without leaving it, the answer is said and the next request takes
 * the focus, and everybody who asked to join is let in at once; the English page.
 */
test("the Inbox answers a request in two presses and goes on to the next one", async ({
  page,
  request,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");
  const eventId = /\/events\/([0-9a-f-]{36})$/.exec(eventUrl)?.[1] ?? "";
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const live = await request.post(`${CONTROL}/event-status`, { data: { eventId, status: "live" } });
  expect(live.status()).toBe(204);
  const members = await request.post(`${CONTROL}/players`, {
    data: { eventId, usernames: [`target_${tag}`] },
  });
  expect(members.status()).toBe(204);
  const asking = await request.post(`${CONTROL}/players`, {
    data: { eventId, usernames: [`lynx_${tag}`, `hare_${tag}`], status: "pending" },
  });
  expect(asking.status()).toBe(204);

  await asksAs(request, eventId, `ask1_${tag}`, [prize(1), prize(2), prize(3)]);
  await asksAs(request, eventId, `ask2_${tag}`, [prize(4), prize(5), prize(6)]);
  await asksAs(request, eventId, `ask3_${tag}`, [
    { kind: "report_player", text: "يسيء للآخرين", reportedUsername: `target_${tag}` },
    { kind: "question", text: "أين المسرح؟" },
  ]);

  await page.goto(eventUrl);
  await openFromMenu(page, "الوارد");
  await expect(page.getByRole("heading", { name: "الوارد", level: 1 })).toBeVisible();

  // Somebody stands at the prize desk, so prizes come first; then the other requests, then who asks to join.
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 2 })).toHaveText([
    "المساعدة 8",
    "طلبات الانضمام 2",
  ]);
  const rows = main.getByRole("list", { name: "المساعدة", exact: true }).getByRole("listitem");
  await expect(rows).toHaveCount(8);
  await expect(rows.nth(0)).toContainText("الجائزة 1 لم تصل");
  await expect(rows.nth(5)).toContainText("الجائزة 6 لم تصل");
  await expect(rows.nth(6)).toContainText("يسيء للآخرين");
  await expect(rows.nth(7)).toContainText("أين المسرح؟");
  const joining = main.getByRole("region", { name: /^طلبات الانضمام/ });
  await expect(joining).toContainText("الأقدم: ");
  await expect(joining.getByRole("listitem")).toHaveCount(2);

  await rows
    .nth(0)
    .getByRole("button", { name: `رد: @ask1_${tag}` })
    .click();
  const drawer = page.getByRole("dialog", { name: `@ask1_${tag}` });
  await expect(drawer).toContainText("الجائزة 1 لم تصل");
  const reply = drawer.getByRole("textbox", { name: "الرد" });
  await expect(reply).toBeFocused();
  await reply.fill("جائزتك جاهزة عند المكتب");
  await drawer.getByRole("button", { name: "إرسال الرد" }).click();
  await expect(page.getByRole("status").filter({ hasText: "أُرسل الرد" })).toBeVisible();
  await expect(drawer).toHaveCount(0);
  await expect(rows).toHaveCount(7);
  await expect(main.getByRole("heading", { name: "المساعدة 7", level: 2 })).toBeVisible();
  await expect(rows.nth(0)).toContainText("الجائزة 2 لم تصل");
  await expect(rows.nth(0).getByRole("button", { name: `رد: @ask1_${tag}` })).toBeFocused();

  // A report names who it is about, and leads to that player.
  await page
    .getByRole("button", { name: `رد: @ask3_${tag}` })
    .first()
    .click();
  const report = page.getByRole("dialog", { name: `@ask3_${tag}` });
  await expect(report.getByRole("link", { name: new RegExp(`target_${tag}`) })).toBeVisible();
  await report.getByRole("button", { name: "إغلاق", exact: true }).click();
  await expect(report).toHaveCount(0);

  // Everybody who asked to join, at once: it asks first, and the focus goes to what still waits.
  await joining.getByRole("button", { name: "قبول الكل" }).click();
  await page
    .getByRole("alertdialog", { name: "قبول كل الطلبات؟" })
    .getByRole("button", { name: "قبول الكل" })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "قُبل: 2. بانتظار القرار: 0." }),
  ).toBeVisible();
  await expect(joining).toHaveCount(0);
  await expect(rows).toHaveCount(7);
  await expect(rows.nth(0).getByRole("button", { name: `رد: @ask1_${tag}` })).toBeFocused();

  await page.goto(`${eventUrl.replace("/ar/", "/en/")}/inbox`);
  await expect(page.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Help 7", level: 2 })).toBeVisible();
  await expect(main.getByRole("listitem")).toHaveCount(7);
});

test("the Inbox says nothing is waiting for a quiet event, and a link opens the Help desk on its own list", async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");
  await page.goto(`${eventUrl}/inbox`);
  await expect(page.getByRole("heading", { name: "الوارد", level: 1 })).toBeVisible();
  await expect(page.getByText("لا شيء بانتظارك")).toBeVisible();
  // The control room opens with the event, so a draft does not lead there.
  await expect(page.getByRole("main").getByRole("link", { name: "غرفة التحكم" })).toHaveCount(0);

  await page.goto(`${eventUrl}/help?status=closed&kind=nonsense`);
  await expect(page.getByRole("button", { name: /^مغلقة/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByLabel("النوع")).toHaveValue("");
  await page.getByRole("button", { name: "إزالة عوامل التصفية" }).click();
  await expect(page).toHaveURL(/\/help$/);
  // Back at the open requests: there are none, and nobody has asked so far, so nothing is left to filter.
  await expect(page.getByText("لا شيء بانتظارك")).toBeVisible();
  await expect(page.getByRole("button", { name: /^(مفتوحة|مغلقة)/ })).toHaveCount(0);
});
