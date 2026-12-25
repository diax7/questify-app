import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's Usage view (T-609, FR-1730, ADR-394), desktop and phone, English and Arabic: one table of the organizers,
 * whose names open their events. The organizer a run just created is the newest, so it is the first row; its event is a
 * new draft with no players, so every figure is 0.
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

test("in English an admin reads an organizer's figures and opens its events", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/usage");
  await expect(page.getByRole("heading", { name: "Usage", level: 1 })).toBeVisible();
  const table = page.getByRole("group", { name: "Usage" }).getByRole("table");
  for (const column of ["Events", "Players", "Invitations sent", "Alert emails sent"]) {
    await expect(table.getByRole("columnheader", { name: column, exact: true })).toHaveCount(1);
  }
  const row = table.locator("tbody").getByRole("row").first();
  await expect(row.getByRole("cell")).toHaveText(["1", "0", "0", "0"]);
  const organizer = row.getByRole("link");
  await organizer.click();
  const events = page.getByRole("dialog");
  await expect(events.getByRole("listitem")).toContainText(
    "Players: 0 · Invitations sent: 0 · Alert emails: 0",
  );
  await expect(events.getByText("Draft", { exact: true })).toBeVisible();
  await events.getByRole("button", { name: "Close" }).click();
  await expect(events).toHaveCount(0);
  await expect(organizer).toBeFocused();
  await expectNoSidewaysScroll(page);
});

test("in Arabic the page and its events read right to left", async ({ page }, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/usage");
  await expect(page.getByRole("heading", { name: "الاستخدام", level: 1 })).toBeVisible();
  const table = page.getByRole("group", { name: "الاستخدام" }).getByRole("table");
  await table.locator("tbody").getByRole("link").first().click();
  await expect(page.getByRole("dialog").getByRole("listitem")).toContainText("اللاعبون: 0");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectNoSidewaysScroll(page);
});

test("a person who is not an admin does not get the page's data", async ({ page }, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const answer = await page.request.get("/v1/admin/usage");
  expect(answer.status()).toBe(404);
});
