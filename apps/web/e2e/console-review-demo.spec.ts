import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openPageMenu } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;
const REVIEWER_PHONE = "0500000731";

/**
 * The console's App Review demo (T-710, FR-1406, FR-1407, FR-1736), desktop and phone: an admin creates the demo with the
 * reviewer's phone, prepares it for a build and sees the new fixed code once, and closes the window. The demo is one row
 * for the whole platform, so the first run creates it and the next one finds it; every run prepares and closes it.
 */
async function asAdmin(page: Page, project: string): Promise<void> {
  await openBuilder(page, project);
  const eventId = new URL(page.url()).pathname.split("/")[5] ?? "";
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

/** Creates the demo when this run is the first to find none. */
async function createIfMissing(page: Page): Promise<void> {
  const none = page.getByText("No demo yet");
  const facts = page.getByRole("heading", { name: "Demo event" });
  await expect(none.or(facts)).toBeVisible();
  if (await none.isVisible()) {
    await page.getByRole("button", { name: "Create the demo" }).click();
    const asked = page.getByRole("dialog", { name: "Create the demo" });
    await asked.getByLabel("Reviewer phone").fill(REVIEWER_PHONE);
    await asked.getByRole("button", { name: "Create the demo" }).click();
    await expect(page.getByText("Demo created.")).toBeVisible();
  }
  await expect(facts).toBeVisible();
  await expect(page.getByText("+966500000731")).toBeVisible();
}

test("an admin creates the review demo, prepares it and sees the code once, and closes the window", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/review-demo");
  await expect(page.getByRole("heading", { name: "App Review demo" })).toBeVisible();
  await createIfMissing(page);
  await expect(page.getByRole("region", { name: "Quest types" })).toContainText("Scan a QR code");
  await expectNoSidewaysScroll(page);

  const header = page.getByRole("main").locator("header").first();
  const prepare = page.getByRole("button", { name: "Prepare for review" }).first();
  const asked = page.getByRole("dialog", { name: "Prepare for review?" });
  const code = page.getByRole("alert").filter({ hasText: "Fixed sign-in code" });
  await prepare.click();
  await expect(asked).toContainText("a new code replaces the old one");
  await asked.getByRole("button", { name: "Cancel" }).click();
  await expect(code).toHaveCount(0);

  await prepare.click();
  await asked.getByRole("button", { name: "Prepare for review" }).click();
  await expect(asked.getByText("Enter the version, like 1.4.0.")).toBeVisible();
  await asked.getByLabel("App version").fill("1.4.0");
  await asked.getByRole("button", { name: "Prepare for review" }).click();
  await expect(page.getByText("Ready for review.")).toBeVisible();
  await expect(code.locator("strong")).toHaveText(/^\d{6}$/);
  await expect(code).toContainText("Shown once.");
  await expect(header).toContainText("App version: 1.4.0");
  await expectNoSidewaysScroll(page);

  // The code is shown once: a reload keeps the window open and does not show the code again.
  await page.reload();
  await expect(header).toContainText("Until ");
  await expect(code).toHaveCount(0);

  const menu = await openPageMenu(page);
  await menu.getByRole("menuitem", { name: "Close window" }).click();
  const closing = page.getByRole("alertdialog", { name: "Close the review window?" });
  await expect(closing).toContainText("The fixed code stops working");
  await closing.getByRole("button", { name: "Close window" }).click();
  await expect(page.getByText("Window closed.")).toBeVisible();
  await expect(header).toContainText("Closed");
  await expect((await openPageMenu(page)).getByRole("menuitem")).toHaveText([
    "Change reviewer number",
  ]);
  await expectNoSidewaysScroll(page);
});
