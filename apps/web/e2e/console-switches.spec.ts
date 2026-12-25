import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { CONTROL_PORT, WEB_ORIGIN } from "#e2e/paths.ts";

const WEB = WEB_ORIGIN;
const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's switches and tuning numbers (T-703, FR-1769, FR-1770), desktop and phone, English and Arabic. The platform
 * settings are shared by every spec, so each test puts back what it changed before it ends.
 */
async function asAdmin(page: Page, project: string): Promise<void> {
  await openBuilder(page, project);
  const eventId = page.url().split("/").at(-2) ?? "";
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
  // The switches are shared by every run: start from the app's own, whatever an earlier run left.
  for (const path of ["features/maps", "tuning/rehearsalCap"]) {
    expect(
      (
        await page.request.delete(`/v1/admin/switches/${path}`, { headers: { origin: WEB } })
      ).status(),
    ).toBe(204);
  }
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function configOf(page: Page): Promise<Composed> {
  return (await (await page.request.get("/v1/config")).json()) as Composed;
}

type Composed = { features: Record<string, { enabled: boolean; message: unknown }> };

test("in English a feature is switched off with a message the apps read, then on again", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/switches");
  await expect(page.getByRole("heading", { name: "Platform settings", level: 1 })).toBeVisible();
  const maps = page.getByRole("checkbox", { name: "Maps", exact: true });
  await expect(maps).toBeChecked();

  // Taking it from every player asks once, and the question holds the words they read instead.
  await maps.click();
  const asked = page.getByRole("alertdialog", { name: "Switch off Maps?" });
  await asked.getByLabel("Message in English (optional)").fill("Maps are resting.");
  await asked.getByRole("button", { name: "Switch off", exact: true }).click();
  const arabic = asked.getByLabel("Message in Arabic (optional)");
  await expect(arabic).toBeFocused();
  await expect(arabic).toHaveAttribute("aria-invalid", "true");
  await arabic.fill("الخرائط في استراحة.");
  await asked.getByRole("button", { name: "Switch off", exact: true }).click();
  await expect(asked).toBeHidden();
  await expect(maps).not.toBeChecked();
  // The message says which feature it was, and offers the way back.
  await expect(page.getByRole("status").filter({ hasText: /Maps.?: switched off/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  await expect(page.getByRole("main").getByText("Maps are resting.")).toBeVisible();

  await expect
    .poll(async () => ((await configOf(page)).features["maps"] ?? {}).message)
    .toEqual({ ar: "الخرائط في استراحة.", en: "Maps are resting." });
  expect((await configOf(page)).features["maps"]?.enabled).toBe(false);

  // Its words are changed from its menu; switching it on again asks nothing.
  await (await openMore(page, "Maps")).getByRole("menuitem", { name: "Edit the message" }).click();
  const words = page.getByRole("dialog", { name: "Message for players: Maps" });
  await expect(words.getByLabel("Message in English (optional)")).toHaveValue("Maps are resting.");
  await words.getByRole("button", { name: "Cancel" }).click();
  await maps.click();
  await expect(maps).toBeChecked();
  await expect(page.getByRole("status").filter({ hasText: /Maps.?: switched on/ })).toBeVisible();
  await expect
    .poll(async () => (await configOf(page)).features["maps"])
    .toMatchObject({ enabled: true, message: null });
});

test("in English a feature is found by its name", async ({ page }, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/switches");
  const search = page.getByRole("main").getByRole("searchbox", { name: "Search" });
  await search.fill("map");
  await expect(page.getByRole("main").getByRole("checkbox")).toHaveCount(1);
  await expect(page.getByRole("checkbox", { name: "Maps", exact: true })).toBeVisible();
  await search.fill("nothing like this");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByRole("checkbox", { name: "Agenda", exact: true })).toBeVisible();
});

test("in English a number is saved inside its range and put back to the default", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/switches?tab=numbers");
  const name = "Rehearsal accounts per event (maximum)";
  const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name }) });
  const drawer = page.getByRole("dialog", { name });
  await expect(row).toContainText("25");

  await row.getByRole("link", { name }).click();
  const field = drawer.getByLabel("Number (1 to 100)");
  await expect(field).toHaveValue("25");
  await field.fill("101");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer.getByText("Enter a whole number from 1 to 100.")).toBeVisible();
  await expect(field).toBeFocused();
  await field.fill("30");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(row).toContainText("30");
  await expect(row).toContainText("Changed");

  await row.getByRole("link", { name }).click();
  await drawer.getByRole("button", { name: `More actions: ${name}` }).click();
  await page.getByRole("menuitem", { name: "Back to 25" }).click();
  await expect(drawer).toBeHidden();
  await expect(row).toContainText("25");
  await expect(row).not.toContainText("Changed");
});

test("in Arabic the page mirrors, names every feature, and does not scroll sideways", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/switches");
  await expect(page.getByRole("heading", { name: "إعدادات المنصة", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("checkbox", { name: "الخرائط" })).toBeChecked();
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "الأرقام", exact: true }).click();
  await expect(page).toHaveURL(/[?&]tab=numbers$/);
  await expect(page.getByRole("list", { name: "الأرقام" }).getByRole("listitem")).not.toHaveCount(0);
  await expectNoSidewaysScroll(page);
});
