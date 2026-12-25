import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { expectCleanLayout, waitUntilSettled, watchRequests } from "#e2e/layout.ts";
import { openFromMenu, openMore } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/** The filled page read as the layout check reads every page: no overflow, overlap, small text or nested box. */
async function checkLayout(page: Page, where: string): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, 0));
  await waitUntilSettled(page, where);
  await expectCleanLayout(page, where);
}

/**
 * The Operators page while the event is live (T-617, FR-1844), in Arabic: three operators (one active a minute or two
 * ago, one quiet for 45 minutes, one who never scanned) in one list under the day's numbers, the most recently active
 * first; one of them opened; the latest actions with whom each was for and "View more"; and a message to all of them that
 * is checked, confirmed with the number of operators it reaches, sent and listed. Then the page in English.
 */
test("the owner sees what each operator did and sends the operators a message", async ({
  page,
  request,
}, info) => {
  test.setTimeout(150_000);
  watchRequests(page);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");
  const eventId = /\/events\/([0-9a-f-]{36})$/.exec(eventUrl)?.[1] ?? "";
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const live = await request.post(`${CONTROL}/event-status`, { data: { eventId, status: "live" } });
  expect(live.status()).toBe(204);
  const seeded = await request.post(`${CONTROL}/operator-seed`, {
    data: {
      eventId,
      operators: [
        { username: `nora_${tag}`, scans: [2, 3, 4, 6, 8, 10] },
        { username: `omar_${tag}`, scans: [45, 50] },
        { username: `sami_${tag}`, scans: [], banned: true },
      ],
    },
  });
  expect(seeded.status(), await seeded.text()).toBe(204);

  await page.goto(eventUrl);
  await openFromMenu(page, "في الموقع");
  await expect(page.getByRole("heading", { name: "المشغّلون", level: 1 })).toBeVisible();

  // The numbers: one operator active in the last 30 minutes, eight scans in the last hour.
  const number = (list: string, name: string) =>
    page.getByRole("list", { name: list }).getByRole("listitem").filter({ hasText: name });
  await expect(number("نشاط كل مشغّل", "نشطون خلال 30 دقيقة")).toHaveText(/1$/);
  await expect(number("نشاط كل مشغّل", "المسح خلال آخر ساعة")).toHaveText(/8$/);

  // Everybody, the most recently active first; the quiet ones are marked, and the one who never acted says so.
  const people = page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: /^@/ }) });
  await expect(people).toHaveCount(3);
  await expect(people.nth(0)).toContainText(`@nora_${tag}`);
  await expect(people.nth(0)).toContainText(/مسح · قبل (دقيقتين|\d+ دقائق)/);
  await expect(people.nth(0)).toContainText("المسح اليوم: 6");
  await expect(people.nth(0)).not.toContainText("بلا نشاط");
  await expect(people.nth(1)).toContainText(`@omar_${tag}`);
  await expect(people.nth(1)).toContainText(/قبل 4[5-9] دقيقة/);
  await expect(people.nth(1)).toContainText("بلا نشاط");
  await expect(people.nth(2)).toContainText(`@sami_${tag}`);
  await expect(people.nth(2)).toContainText("لا نشاط بعد");
  await expect(people.nth(2)).toContainText("بلا نشاط");

  // The latest actions: five, then all eight with "View more"; the button goes when there is no more.
  const recent = page.getByRole("region", { name: "آخر الإجراءات" });
  await expect(recent.getByRole("listitem")).toHaveCount(5);
  await expect(recent.getByRole("listitem").first()).toContainText(
    /مسح: .*البوابة الرئيسية.* ← .*@/,
  );
  await recent.getByRole("button", { name: "عرض المزيد" }).click();
  await expect(recent.getByRole("listitem")).toHaveCount(8);
  await expect(recent.getByRole("button", { name: "عرض المزيد" })).toHaveCount(0);
  await checkLayout(page, `${info.project.name} operators activity`);

  // One of them in full: what they did today and at which stations.
  await people.nth(0).getByRole("link").click();
  const nora = page.getByRole("dialog", { name: `@nora_${tag}` });
  await expect(nora).toContainText("المسح: 6 في آخر ساعة، 6 اليوم");
  await expect(nora.getByRole("region", { name: "المحطات اليوم" })).toContainText(
    "البوابة الرئيسية",
  );
  await nora.getByRole("button", { name: "إغلاق", exact: true }).click();
  await expect(nora).toHaveCount(0);

  // The message: what is wrong with a field is said under it, a good one asks first and says how many it reaches.
  const more = page.getByRole("main").getByRole("button", { name: "إجراءات أخرى", exact: true });
  await more.click();
  await page.getByRole("menuitem", { name: "رسالة إلى كل مشغّل" }).click();
  const message = page.getByRole("dialog", { name: "رسالة إلى كل مشغّل" });
  const send = message.getByRole("button", { name: "إرسال" });
  await send.click();
  await expect(message.getByText("اكتبه بالعربية أو الإنجليزية.")).toHaveCount(2);
  await expect(message.getByLabel("العنوان بالعربية")).toBeFocused();
  await message.getByLabel("العنوان بالعربية").fill("تغيير البوابة");
  await message.getByLabel("العنوان بالإنجليزية").fill("Gate change");
  await message.getByLabel("النص بالعربية").fill("البوابة 3 مغلقة. استخدموا البوابة 1.");
  await message.getByLabel("النص بالإنجليزية").fill("Call 0551234567");
  await send.click();
  await expect(message.getByText("لا يُسمح بأرقام الهاتف في الرسالة.")).toBeVisible();
  await message.getByLabel("النص بالإنجليزية").fill("Gate 3 is closed. Use gate 1.");
  await expect(message.getByText("29 من 140")).toBeVisible();
  // Three operators are listed, but the banned one is not told.
  await expect(message.getByText("ستصل إلى: 2")).toBeVisible();
  await checkLayout(page, `${info.project.name} operators message`);
  await send.click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("عدد من سيصلهم الإشعار: 2، ولن يصل إلى غيرهم.");
  await confirm.getByRole("button", { name: "إرسال" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "عدد من وصلهم الإشعار: 2" }),
  ).toBeVisible();
  await expect(message).toHaveCount(0);
  const sent = page.getByRole("region", { name: "الرسائل إلى كل مشغّل" }).getByRole("listitem");
  await expect(sent).toContainText("وصلت إلى: 2");
  await sent.getByRole("link", { name: "تغيير البوابة" }).click();
  await expect(page.getByRole("dialog", { name: "تغيير البوابة" })).toContainText(
    "Gate 3 is closed. Use gate 1.",
  );

  await page.goto(`${eventUrl.replace("/ar/", "/en/")}/operators`);
  await expect(page.getByRole("heading", { name: "Operators", level: 1 })).toBeVisible();
  await expect(number("Operator activity", "Scans in the last hour")).toHaveText(/8$/);
  await expect(people.nth(0)).toContainText(/Scan · \d+ minutes ago/);
  await expect(people.nth(1)).toContainText("Idle");
  await expect(page.getByRole("region", { name: "Operator messages" })).toContainText(
    "Notified: 2",
  );
  await checkLayout(page, `${info.project.name} operators activity en`);
});

test("the Operators page shows no numbers and offers no message for an event with no operators", async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");
  await page.goto(`${eventUrl}/operators`);
  await expect(page.getByText("لا يوجد مشغّلون بعد")).toBeVisible();
  await expect(page.getByRole("list", { name: "نشاط كل مشغّل" })).toHaveCount(0);
  const menu = await openMore(page);
  await expect(menu.getByRole("menuitem")).not.toHaveCount(0);
  await expect(menu.getByRole("menuitem", { name: "رسالة إلى كل مشغّل" })).toHaveCount(0);
});
