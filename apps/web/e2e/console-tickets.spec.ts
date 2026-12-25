import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openFromMenu } from "#e2e/nav.ts";
import { API_ORIGIN, CONTROL_PORT } from "#e2e/paths.ts";

const API = API_ORIGIN;

/** The requests in sight, in the list of this name. */
const rowsOf = (page: Page, list: string) =>
  page.getByRole("list", { name: list, exact: true }).getByRole("listitem");

/**
 * Escalation and Questify's queue (T-312), in Arabic: the owner escalates a player's question with a note, it waits
 * under With Questify read-only, a Questify admin answers it from the console's queue, which opens again without it, and
 * the dashboard's Closed list says the Questify team answered. A request never escalated, typed into the console's
 * address, is not found.
 */
test("an escalated ticket reaches the console, Questify answers, the dashboard shows it", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const event = page.url().replace(/\/quests$/, "");
  const eventId = event.split("/").at(-1) ?? "";
  const control = `http://127.0.0.1:${CONTROL_PORT}`;
  expect(
    (
      await page.request.post(`${control}/event-status`, { data: { eventId, status: "live" } })
    ).status(),
  ).toBe(204);
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const name = `@esc_${tag}`;
  const player = (await (
    await page.request.post(`${control}/player-token`, {
      data: { eventId, usernames: [`esc_${tag}`] },
    })
  ).json()) as { token: string };
  const send = async (text: string) => {
    const sent = await page.request.post(`${API}/v1/events/${eventId}/tickets`, {
      headers: { authorization: `Bearer ${player.token}`, "idempotency-key": crypto.randomUUID() },
      data: { kind: "question", text },
    });
    expect(sent.status(), await sent.text()).toBe(201);
    return ((await sent.json()) as { ticket: { id: string } }).ticket.id;
  };
  await send("أين أستلم جائزتي؟");
  const never = await send("سؤال آخر");

  await page.goto(`${event}/help`);
  const open = rowsOf(page, "مفتوحة");
  await expect(open).toHaveCount(2);
  await open
    .filter({ hasText: "أين أستلم جائزتي؟" })
    .getByRole("button", { name: `رد: ${name}` })
    .click();
  const drawer = page.getByRole("dialog", { name });
  await drawer.getByRole("button", { name: /^إجراءات أخرى/ }).click();
  await page.getByRole("menuitem", { name: "إحالة إلى Questify" }).click();
  const pass = page.getByRole("dialog", { name: "إحالة إلى Questify" });
  await pass.getByRole("textbox", { name: "ماذا جرّبت؟" }).fill("سألنا مكتب الجوائز");
  await pass.getByRole("button", { name: "إحالة إلى Questify" }).click();
  await expect(open).toHaveCount(1);

  expect((await page.request.post(`${control}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
  await page.goto("/ar/console");
  await openFromMenu(page, "طلبات المساعدة");
  await expect(page.getByRole("heading", { name: "طلبات المساعدة", level: 1 })).toBeVisible();
  const row = rowsOf(page, "طلبات المساعدة").filter({ hasText: name });
  await expect(row).toContainText("أين أستلم جائزتي؟");
  await row.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(page.getByText("ملاحظة فريق الفعالية")).toBeVisible();
  await expect(page.getByText("سألنا مكتب الجوائز", { exact: true })).toBeVisible();
  // Where it comes from is one closed line under the request, with its links once it is opened.
  const details = page.getByRole("button", { name: "التفاصيل" });
  await expect(details).toHaveAttribute("aria-expanded", "false");
  await details.click();
  await expect(
    page.getByRole("main").locator(`a[href$="/console/events/${eventId}"]`),
  ).toBeVisible();

  const reply = page.getByRole("textbox", { name: "الرد" });
  await page.getByRole("button", { name: "إرسال الرد" }).click();
  await expect(page.getByText("اكتب الرد")).toBeVisible();
  await expect(reply).toBeFocused();
  await reply.fill("من البوابة 3");
  await page.getByRole("button", { name: "إرسال الرد" }).click();
  // The queue opens again, without what was just answered.
  await expect(page).toHaveURL(/\/ar\/console\/tickets$/);
  await expect(page.getByRole("status").filter({ hasText: "أُرسل الرد" })).toBeVisible();
  await expect(row).toHaveCount(0);

  await page.goto(`/ar/console/tickets/${never}`);
  await expect(page.getByText("هذه الصفحة غير موجودة")).toBeVisible();

  await page.goto(`${event}/help?status=closed`);
  await rowsOf(page, "مغلقة").getByRole("link", { name }).click();
  await expect(drawer.getByRole("region", { name: "الرد" })).toContainText("من البوابة 3");
  await expect(drawer).toContainText("ردّ عليه فريق Questify");

  const mine = await page.request.get(`${API}/v1/me/tickets`, {
    headers: { authorization: `Bearer ${player.token}` },
  });
  const answered = (
    (await mine.json()) as { tickets: { reply: string | null; answeredBy: string | null }[] }
  ).tickets.find((ticket) => ticket.reply === "من البوابة 3");
  expect(answered?.answeredBy).toBe("questify");
});
