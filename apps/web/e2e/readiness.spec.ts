import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** A new draft with dates set and nothing else: two items done, four to check, two needed. */
async function openOverview(page: Page, project: string) {
  await openBuilder(page, project);
  const eventUrl = page.url().replace(/\/quests$/, "");
  await page.goto(eventUrl);
  return { eventUrl, eventId: eventUrl.split("/").at(-1) ?? "" };
}

/**
 * The owner's go-live checklist on the event's own page (T-618, FR-1845, OD-28), in Arabic: how much is ready, what is
 * needed first, each open line with a verb and the way to do it, the first of them as the page's main button, nothing
 * blocked and nothing sideways.
 */
test("the event's page lists what is needed, what to check and what is ready, each open line with its step", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const { eventUrl } = await openOverview(page, info.project.name);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByTestId("readiness-counts")).toContainText("2 من 8 جاهزة");
  const needed = page.getByRole("region", { name: "مطلوب", exact: true });
  const check = page.getByRole("region", { name: "للمراجعة", exact: true });
  await expect(needed.getByRole("listitem")).toHaveCount(2);
  await expect(check.getByRole("listitem")).toHaveCount(4);
  await expect(needed).toContainText("لم يُطلب التفعيل");
  await expect(check.getByRole("listitem").filter({ hasText: "البروفة" })).toContainText(
    "لم تُجرَ بعد",
  );
  // What is ready is folded away; it opens to its lines.
  const ready = page.getByRole("list", { name: "جاهز" });
  await expect(ready).toBeHidden();
  await page.getByText(/^جاهز\s+2$/).click();
  await expect(ready.getByRole("listitem")).toHaveCount(2);
  await expect(ready).toContainText("البدء والانتهاء محدَّدان");
  await expectNoSidewaysScroll(page);

  // The first needed line is the page's main button too; the button in the line says what it is about.
  const main = page.getByRole("link", { name: "إضافة مهمة", exact: true });
  await expect(main).toHaveAttribute("href", /\/quests\?new=1$/);
  await needed.getByRole("link", { name: "إضافة مهمة: المهام" }).click();
  await expect(page).toHaveURL(/\/quests\?new=1$/);

  await page.goto(eventUrl);
  await check.getByRole("button", { name: "البروفة على الجوال: البروفة" }).click();
  await expect(page.getByRole("heading", { name: "البروفة على الجوال" })).toBeFocused();
});

test("the same checklist reads in English, asks Questify from its line, and is the guided setup's last step", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const { eventUrl } = await openOverview(page, info.project.name);
  const event = eventUrl.replace("/ar/", "/en/");
  await page.goto(event);
  await expect(page.getByTestId("readiness-counts")).toContainText("2 of 8 ready");
  const needed = page.getByRole("region", { name: "Needed", exact: true });
  await expect(needed).toContainText("Not requested");
  await expect(
    page.getByRole("region", { name: "To check", exact: true }).getByRole("listitem"),
  ).toHaveCount(4);
  await expectNoSidewaysScroll(page);

  await needed.getByRole("button", { name: "Ask Questify: Activation" }).click();
  await expect(page.getByText("Request sent", { exact: true })).toBeVisible();
  // Now it is Questify's turn: the line says so, and its button is gone.
  await expect(needed.getByRole("button", { name: /^Ask Questify/ })).toHaveCount(0);
  await expect(page.getByRole("main").getByText("Waiting for Questify").first()).toBeVisible();
  await (
    await openMore(page, "Activation")
  )
    .getByRole("menuitem", { name: "Withdraw request" })
    .click();
  const asking = page.getByRole("alertdialog", { name: "Withdraw the request?" });
  await asking.getByRole("button", { name: "Withdraw request" }).click();
  await expect(needed.getByRole("button", { name: "Ask Questify: Activation" })).toBeVisible();

  await page.goto(`${event}/setup?step=review`);
  await expect(page.getByRole("heading", { name: "Try your event, then review it" })).toBeVisible();
  await expect(page.getByTestId("readiness-counts")).toContainText("2 of 8 ready");
});

/**
 * The console's Readiness list (T-618): the events that start within 14 days, one row each with how far the checklist
 * their owner reads is; what is open unfolds under the row. Platform admins only.
 */
async function asAdminWithEventSoon(page: Page, project: string): Promise<string> {
  const { eventId } = await openOverview(page, project);
  expect((await page.request.post(`${CONTROL}/event-soon`, { data: { eventId } })).status()).toBe(
    204,
  );
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
  return eventId;
}

/** One event's row. Its name is no help: every event of these checks has the same one. */
const rowOf = (page: Page, eventId: string) =>
  page.locator(`[data-event="${eventId}"]`).locator("xpath=ancestor::li[1]");

test("in English an admin reads the events starting soon with what is still open", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const eventId = await asAdminWithEventSoon(page, info.project.name);
  await page.goto("/en/console/readiness");
  await expect(page.getByRole("heading", { name: "Readiness", level: 1 })).toBeVisible();
  const row = rowOf(page, eventId);
  await expect(row.getByTestId("readiness-counts")).toContainText("Needed: 2");
  await expect(row.getByTestId("readiness-counts")).toContainText("To check: 5");
  await expect(row.getByTestId("readiness-counts")).toContainText("Ready: 2");
  await expect(row).toContainText(/Starts .*\d{4}/);

  // What is open unfolds under the row; what is done is only counted.
  await row.getByRole("button", { expanded: false }).click();
  const checks = row.locator("xpath=following-sibling::li[1]");
  await expect(checks.locator('[data-key="rehearsal"]')).toContainText("Not played yet");
  await expect(checks.locator('[data-key="dates"]')).toHaveCount(0);
  await expectNoSidewaysScroll(page);
  // Several rows can be open at once, so each of these buttons names its own event.
  await checks.getByRole("link", { name: /^Open the event: ./ }).click();
  await expect(page).toHaveURL(new RegExp(`/console/events/${eventId}$`));
});

test("in Arabic the list reads right to left without sideways scrolling", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const eventId = await asAdminWithEventSoon(page, info.project.name);
  await page.goto("/ar/console/readiness");
  await expect(page.getByRole("heading", { name: "الجاهزية", level: 1 })).toBeVisible();
  const row = rowOf(page, eventId);
  await expect(row.getByTestId("readiness-counts")).toContainText("مطلوب: 2");
  await row.getByRole("button", { expanded: false }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectNoSidewaysScroll(page);
});

test("two events with one name are two rows and no repeated landmark", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180_000);
  const { eventId: first } = await openOverview(page, info.project.name);
  expect(
    (await page.request.post(`${CONTROL}/event-soon`, { data: { eventId: first } })).status(),
  ).toBe(204);
  // A second owner needs a browser of their own; both events are named alike by `openBuilder`.
  const admin = await browser.newContext({ baseURL: info.project.use.baseURL ?? "" });
  try {
    const other = await admin.newPage();
    const second = await asAdminWithEventSoon(other, info.project.name);
    await other.goto("/en/console/readiness");
    await expect(other.getByRole("heading", { name: "Readiness", level: 1 })).toBeVisible();
    for (const eventId of [first, second]) {
      await rowOf(other, eventId).getByRole("button", { expanded: false }).click();
    }
    await expect(other.getByRole("link", { name: /^Open the event: ./ })).toHaveCount(2);
    const result = await new AxeBuilder({ page: other }).withRules(["landmark-unique"]).analyze();
    expect(result.violations.map((one) => one.id)).toEqual([]);
  } finally {
    await admin.close();
  }
});

test("a person who is not an admin does not get the list", async ({ page }, info) => {
  test.setTimeout(120_000);
  await openOverview(page, info.project.name);
  expect((await page.request.get("/v1/admin/readiness")).status()).toBe(404);
});
