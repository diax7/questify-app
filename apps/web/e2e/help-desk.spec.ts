import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openFromMenu, openTab, tabNamed } from "#e2e/nav.ts";
import { API_ORIGIN, CONTROL_PORT } from "#e2e/paths.ts";

const API = API_ORIGIN;
const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/** Makes the open event live and has one player ask these questions. */
async function asked(
  request: APIRequestContext,
  eventId: string,
  username: string,
  questions: readonly string[],
): Promise<void> {
  const live = await request.post(`${CONTROL}/event-status`, { data: { eventId, status: "live" } });
  expect(live.status()).toBe(204);
  const player = (await (
    await request.post(`${CONTROL}/player-token`, { data: { eventId, usernames: [username] } })
  ).json()) as { token: string };
  for (const text of questions) {
    const sent = await request.post(`${API}/v1/events/${eventId}/tickets`, {
      headers: {
        authorization: `Bearer ${player.token}`,
        "idempotency-key": crypto.randomUUID(),
      },
      data: { kind: "question", text },
    });
    expect(sent.status(), await sent.text()).toBe(201);
  }
}

/** The requests in sight, in the list of this name. */
const rowsOf = (page: Page, list: string) =>
  page.getByRole("list", { name: list, exact: true }).getByRole("listitem");

/**
 * The help desk on the dashboard (T-310), in Arabic: a player's question sent through the API shows under Open, the
 * owner opens it beside the list and replies, it moves to Closed with who answered, a second answer from another tab is
 * refused, and the event's Help desk switch is on by default.
 */
test("the owner answers a player's question, and a second answer is refused", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const event = page.url().replace(/\/quests$/, "");
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const name = `@help_${tag}`;
  await asked(page.request, event.split("/").at(-1) ?? "", `help_${tag}`, ["أين المسرح الرئيسي؟"]);

  await page.goto(`${event}/features`);
  await expect(page.getByLabel("تشغيل المساعدة في الفعالية")).toBeChecked();
  await openFromMenu(page, "الوارد");
  await expect(tabNamed(page, "المساعدة")).toHaveAccessibleName(/\(بانتظارك: 1\)$/);
  await openTab(page, "المساعدة");
  await expect(page.getByRole("heading", { name: "المساعدة", level: 1 })).toBeVisible();
  // Every request is open, so there is no other list to choose: the open ones stand there, and their kind says how many.
  await expect(page.getByRole("button", { name: /^(مفتوحة|مغلقة)/ })).toHaveCount(0);
  await expect(page.getByRole("option", { name: "سؤال (1)" })).toBeAttached();
  const open = rowsOf(page, "مفتوحة");
  await expect(open).toHaveCount(1);
  await expect(open).toContainText(name);
  await expect(open).toContainText("أين المسرح الرئيسي؟");

  // A second tab holds the same open request, so its answer comes second.
  const other = await page.context().newPage();
  await other.goto(page.url());
  await expect(rowsOf(other, "مفتوحة")).toHaveCount(1);

  await open.getByRole("button", { name: `رد: ${name}` }).click();
  const drawer = page.getByRole("dialog", { name });
  await expect(drawer).toContainText("عن الفعالية");
  const reply = drawer.getByRole("textbox", { name: "الرد" });
  await expect(reply).toBeFocused();
  await drawer.getByRole("button", { name: "إرسال الرد" }).click();
  await expect(drawer.getByText("اكتب الرد")).toBeVisible();
  await expect(reply).toBeFocused();
  await reply.fill("خلف القاعة ب");
  await drawer.getByRole("button", { name: "إرسال الرد" }).click();
  await expect(page.getByRole("status").filter({ hasText: "أُرسل الرد" })).toBeVisible();
  await expect(page.getByText("لا شيء بانتظارك")).toBeVisible();
  // Nothing is left that could take the focus, so it stands on the page's name.
  await expect(page.getByRole("heading", { name: "المساعدة", level: 1 })).toBeFocused();

  await page.getByRole("button", { name: /^مغلقة\s*1$/ }).click();
  await expect(page).toHaveURL(/\/help\?status=closed$/);
  await page.reload();
  await expect(page.getByRole("button", { name: /^مغلقة\s*1$/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const closed = rowsOf(page, "مغلقة");
  await expect(closed).toContainText("وصل الرد");
  await closed.getByRole("link", { name }).click();
  await expect(page).toHaveURL(/\/help\?status=closed&edit=/);
  const answered = page.getByRole("dialog", { name });
  await expect(answered.getByRole("region", { name: "الرد" })).toContainText("خلف القاعة ب");
  await expect(answered).toContainText(/الرد من quests\./);
  await expect(answered.getByRole("button", { name: "إرسال الرد" })).toHaveCount(0);

  await other.getByRole("button", { name: `رد: ${name}` }).click();
  const late = other.getByRole("dialog", { name });
  await late.getByRole("button", { name: "تحديد كمحلول" }).click();
  await other
    .getByRole("alertdialog", { name: "إغلاق الطلب دون رد؟" })
    .getByRole("button", { name: "إغلاق الطلب" })
    .click();
  await expect(
    other.getByRole("alert").filter({ hasText: "أغلق أحد أعضاء الفريق هذا الطلب" }),
  ).toBeVisible();
  await expect(late).toBeVisible();
});

/**
 * What the team cannot solve goes on to Questify with what was tried (T-312), from the request's menu; it leaves the open
 * list, the next request takes the focus, and it waits under With Questify without a reply field.
 */
test("a request goes on to Questify with what the team tried", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const event = page.url().replace(/\/quests$/, "");
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const name = `@stuck_${tag}`;
  await asked(page.request, event.split("/").at(-1) ?? "", `stuck_${tag}`, [
    "التطبيق لا يفتح",
    "أين المواقف؟",
  ]);

  await page.goto(`${event}/help`);
  const open = rowsOf(page, "مفتوحة");
  await expect(open).toHaveCount(2);
  await open
    .filter({ hasText: "التطبيق لا يفتح" })
    .getByRole("button", { name: `رد: ${name}` })
    .click();
  const drawer = page.getByRole("dialog", { name });
  await drawer.getByRole("button", { name: /^إجراءات أخرى/ }).click();
  await page.getByRole("menuitem", { name: "إحالة إلى Questify" }).click();
  const pass = page.getByRole("dialog", { name: "إحالة إلى Questify" });
  await pass.getByRole("button", { name: "إحالة إلى Questify" }).click();
  await expect(pass.getByText("اكتب ما جرّبته")).toBeVisible();
  await pass.getByRole("textbox", { name: "ماذا جرّبت؟" }).fill("أعاد تشغيل الجوال");
  await pass.getByRole("button", { name: "إحالة إلى Questify" }).click();
  await expect(page.getByRole("status").filter({ hasText: "أُحيل إلى Questify" })).toBeVisible();
  await expect(open).toHaveCount(1);
  await expect(open.getByRole("button", { name: `رد: ${name}` })).toBeFocused();

  await page.getByRole("button", { name: /^لدى Questify\s*1$/ }).click();
  const held = rowsOf(page, "لدى Questify");
  await expect(held).toHaveCount(1);
  await held.getByRole("link", { name }).click();
  await expect(drawer).toContainText("ملاحظتك إلى Questify: أعاد تشغيل الجوال");
  await expect(drawer.getByRole("textbox")).toHaveCount(0);
});
