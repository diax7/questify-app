import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CONTROL_PORT, WEB_ORIGIN } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;
const PARTS = [
  "Database",
  "Live events",
  "Push notifications",
  "SMS",
  "Email",
  "Background work",
] as const;
const REASON = "Laptop lost at the airport";

/**
 * The console's platform pages (T-709), desktop and phone, English and Arabic: the health view with its six parts, the
 * worst first, the platform numbers, and the admin accounts with the forced sign-out of another admin's session.
 */

async function asAdmin(page: Page, project: string): Promise<void> {
  await openBuilder(page, project);
  const eventId = page.url().split("/").at(-2) ?? "";
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** A second admin in its own browser; its email is read from the API so its card can be found. */
async function otherAdmin(browser: Browser, info: TestInfo) {
  const context = await browser.newContext({
    baseURL: info.project.use.baseURL ?? WEB_ORIGIN,
  });
  const page = await context.newPage();
  await asAdmin(page, info.project.name);
  const me = (await (await page.request.get("/v1/staff/me")).json()) as { email: string };
  return { context, page, email: me.email };
}

test("in English the health view lists six parts with a state, the worst first, and a part opens to its facts", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/health");
  await expect(page.getByRole("heading", { name: "Health", level: 1 })).toBeVisible();
  const parts = page.getByRole("list", { name: "Health" }).locator(":scope > li");
  await expect(parts).toHaveCount(PARTS.length);
  for (const name of PARTS) {
    await expect(parts.filter({ hasText: name }).first()).toContainText(
      /(Working|Needs a look|Down)/,
    );
  }
  const states = (await parts.allInnerTexts()).map((text) =>
    ["Down", "Needs a look", "Working"].findIndex((state) => text.includes(state)),
  );
  expect(states).toEqual(states.toSorted((one, other) => one - other));
  await expect(parts.filter({ hasText: "Database" }).first()).toContainText("Working");
  // One line says what is wrong and by how much; the longer words are behind the sign beside the name.
  await expect(parts.filter({ hasText: "Push notifications" }).first()).toContainText(
    "iPhone: Not set up",
  );
  await expect(
    page.getByRole("button", { name: "More information: Push notifications" }),
  ).toHaveAccessibleDescription(/Not set up on this server\./);

  const push = page.getByRole("button", { name: "Push notifications", exact: true });
  await expect(push).toHaveAttribute("aria-expanded", "false");
  await push.click();
  await expect(push).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Failed in 24 hours", { exact: true })).toBeVisible();
  await push.click();
  await expect(page.getByText("Failed in 24 hours", { exact: true })).toHaveCount(0);

  // Which events are live, and late, stands on Today.
  await page.getByRole("link", { name: "Live events" }).click();
  await expect(page).toHaveURL(/\/en\/console#live-now$/);
  await expect(page.getByRole("heading", { name: /^Live now/ })).toBeFocused();
  await expectNoSidewaysScroll(page);
});

test("in Arabic the health view reads right to left with the states in words", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/health");
  await expect(page.getByRole("heading", { name: "حالة النظام", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const parts = page.getByRole("list", { name: "حالة النظام" }).locator(":scope > li");
  await expect(parts.filter({ hasText: "قاعدة البيانات" }).first()).toContainText("بخير");
  await page.getByRole("button", { name: "الإشعارات", exact: true }).click();
  await expect(page.getByText("iPhone", { exact: true })).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("the platform numbers show counts in groups, in both languages", async ({ page }, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/numbers");
  await expect(page.getByRole("heading", { name: "Platform numbers", level: 1 })).toBeVisible();
  for (const group of ["Organizers", "Events", "Players", "Activity", "Dashboard"]) {
    await expect(page.getByRole("heading", { name: group, level: 2 })).toBeVisible();
  }
  await expect(page.getByText("Points entries, last hour")).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.goto("/ar/console/numbers");
  await expect(page.getByRole("heading", { name: "أرقام المنصة", level: 1 })).toBeVisible();
  await expect(page.getByText("لاعبون في فعاليات جارية")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectNoSidewaysScroll(page);
});

test("an admin sees their own session without an end button, and ends another admin's session", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180_000);
  const other = await otherAdmin(browser, info);
  await asAdmin(page, info.project.name);
  const me = (await (await page.request.get("/v1/staff/me")).json()) as { email: string };
  await page.goto("/en/console/admins");
  await expect(page.getByRole("heading", { name: "Admins", level: 1 })).toBeVisible();

  const main = page.getByRole("main");
  const mine = page.getByRole("dialog", { name: me.email });
  await main.getByRole("link", { name: me.email }).click();
  await expect(mine.getByText("This session")).toBeVisible();
  await mine.getByRole("button", { name: "Close" }).click();
  await expect(mine).toBeHidden();

  const theirs = page.getByRole("dialog", { name: other.email });
  await main.getByRole("link", { name: other.email }).click();
  await expect(theirs.getByRole("listitem")).toHaveCount(1);
  await theirs.getByRole("button", { name: "End session" }).click();
  const asked = page.getByRole("alertdialog", { name: "End the session?" });
  await expect(asked).toContainText(other.email);
  // The button is never grey: pressed without a reason, it says what is missing.
  await asked.getByRole("button", { name: "End session" }).click();
  await expect(asked.getByLabel("Reason")).toBeFocused();
  await asked.getByLabel("Reason").fill(REASON);
  await asked.getByRole("button", { name: "End session" }).click();
  await expect(page.getByText("Session ended.")).toBeVisible();
  await expect(theirs.getByText("No open sessions")).toBeVisible();

  await other.page.goto("/en/console/health");
  await expect(other.page).toHaveURL(/\/sign-in/);
  await expectNoSidewaysScroll(page);
  await other.context.close();
});

test("in Arabic the admins and their sessions read right to left", async ({ page }, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  const me = (await (await page.request.get("/v1/staff/me")).json()) as { email: string };
  await page.goto("/ar/console/admins");
  await expect(page.getByRole("heading", { name: "المشرفون", level: 1 })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: me.email }).click();
  await expect(page.getByRole("dialog", { name: me.email }).getByText("هذه الجلسة")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectNoSidewaysScroll(page);
});

test("a person who is not an admin does not get the pages' data", async ({ page }, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  for (const path of ["health", "numbers", "admins"]) {
    expect((await page.request.get(`/v1/admin/${path}`)).status()).toBe(404);
  }
});
