import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CONTROL_PORT, WEB_ORIGIN } from "#e2e/paths.ts";

const WEB = WEB_ORIGIN;
const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's feature usage (T-714, FR-1839), desktop and phone, English and Arabic: one table, a row for each
 * organizer and a column for each feature. The organizer a run just created has one draft event; Questify switches Cheers
 * off for it, so its row says "Off" there and counts events everywhere else. Its link finds it, and its name leads to its
 * own features, where that is changed.
 */
async function asAdmin(
  page: Page,
  project: string,
): Promise<{ organizerId: string; slug: string }> {
  await openBuilder(page, project);
  const parts = new URL(page.url()).pathname.split("/");
  const organizerId = parts[3] ?? "";
  const eventId = parts[5] ?? "";
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
  const detail = await page.request.get(`/v1/admin/organizers/${organizerId}`);
  expect(detail.status()).toBe(200);
  const { organizer } = (await detail.json()) as { organizer: { slug: string } };
  return { organizerId, slug: organizer.slug };
}

async function cheersOff(page: Page, organizerId: string): Promise<void> {
  const answer = await page.request.put(`/v1/admin/organizers/${organizerId}/features/cheers`, {
    data: { enabled: false },
    headers: { origin: WEB },
  });
  expect(answer.status()).toBe(204);
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** An organizer's row, by where its name leads. */
const rowOf = (page: Page, organizerId: string): Locator =>
  page.getByRole("row").filter({
    has: page.locator(`th a[href$="/console/organizers/${organizerId}?tab=features"]`),
  });

/** What an organizer's row says under one feature. */
async function under(page: Page, organizerId: string, feature: string): Promise<string> {
  const columns = await page.getByRole("columnheader").allTextContents();
  const place = columns.indexOf(feature);
  expect(place, `${feature} has a column`).toBeGreaterThan(0);
  return (await rowOf(page, organizerId).locator("th, td").nth(place).textContent()) ?? "";
}

async function search(page: Page, name: string, button: string, text: string): Promise<void> {
  const main = page.getByRole("main");
  await main.getByRole("searchbox", { name }).fill(text);
  await main.getByRole("button", { name: button, exact: true }).click();
}

test("in English an admin finds an organizer and reads which features are on and used", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const { organizerId, slug } = await asAdmin(page, info.project.name);
  await cheersOff(page, organizerId);
  await page.goto("/en/console/feature-usage");
  await expect(page.getByRole("heading", { name: "Feature usage", level: 1 })).toBeVisible();
  await search(page, "Organizer name or link", "Search", slug);

  await expect(rowOf(page, organizerId)).toBeVisible();
  expect(await under(page, organizerId, "Events")).toBe("1");
  expect(await under(page, organizerId, "Cheers")).toBe("Off");
  // On, and used by no event yet; a feature with nothing of its own to count says in how many events it is on.
  expect(await under(page, organizerId, "Shop")).toBe("0");
  expect(await under(page, organizerId, "Event ranking")).toBe("1");
  await expectNoSidewaysScroll(page);
  await rowOf(page, organizerId).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`/en/console/organizers/${organizerId}\\?tab=features$`));
  await expect(page.getByRole("listitem").filter({ hasText: "Cheers" })).toContainText(
    "Override: off",
  );
});

test("in Arabic the page reads right to left with the same facts", async ({ page }, info) => {
  test.setTimeout(120_000);
  const { organizerId, slug } = await asAdmin(page, info.project.name);
  await cheersOff(page, organizerId);
  await page.goto("/ar/console/feature-usage");
  await expect(page.getByRole("heading", { name: "استخدام الميزات", level: 1 })).toBeVisible();
  await search(page, "اسم الجهة أو رابطها", "بحث", slug);

  await expect(rowOf(page, organizerId)).toBeVisible();
  expect(await under(page, organizerId, "التشجيع")).toBe("متوقفة");
  expect(await under(page, organizerId, "المتجر")).toBe("0");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectNoSidewaysScroll(page);
});

test("the same search again reads the list anew, and its button says so until the answer arrives", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const { organizerId, slug } = await asAdmin(page, info.project.name);
  await page.goto("/en/console/feature-usage");
  await search(page, "Organizer name or link", "Search", slug);
  await expect(rowOf(page, organizerId)).toBeVisible();

  // The next read is held until the test lets it through.
  const held: Route[] = [];
  await page.route("**/v1/admin/feature-usage*", (route) => {
    held.push(route);
  });
  const button = page.getByRole("main").getByRole("button", { name: "Search", exact: true });
  await button.click();
  await expect.poll(() => held.length).toBe(1);
  await expect(button).toHaveAttribute("aria-busy", "true");
  await expect(rowOf(page, organizerId)).toBeVisible();
  await held[0]?.continue();
  await expect(button).toHaveAttribute("aria-busy", "false");
  await expect(rowOf(page, organizerId)).toBeVisible();
});

test("a page of More that failed is said, and can be asked for again", async ({ page }, info) => {
  test.setTimeout(120_000);
  const { organizerId, slug } = await asAdmin(page, info.project.name);
  await page.goto("/en/console/feature-usage");
  // The first page answers for real but claims a next page; the next read fails once, then is held.
  const reads: Route[] = [];
  await page.route("**/v1/admin/feature-usage*", async (route) => {
    const cursor = new URL(route.request().url()).searchParams.get("cursor");
    if (cursor === null) {
      const real = await route.fetch();
      const body = (await real.json()) as Record<string, unknown>;
      await route.fulfill({
        status: real.status(),
        json: { ...body, nextCursor: "00000000-0000-4000-8000-000000000001" },
      });
      return;
    }
    reads.push(route);
    if (reads.length === 1) {
      await route.fulfill({ status: 500, json: { code: "internal_error" } });
    }
  });
  await search(page, "Organizer name or link", "Search", slug);
  await expect(rowOf(page, organizerId)).toBeVisible();

  const more = page.getByRole("button", { name: "More", exact: true });
  await more.click();
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
  await expect(rowOf(page, organizerId)).toBeVisible();
  await more.click();
  await expect.poll(() => reads.length).toBe(2);
  await expect(more).toHaveAttribute("aria-busy", "true");
  await reads[1]?.fulfill({ json: { organizers: [], nextCursor: null } });
  await expect(more).toHaveCount(0);
  await expect(rowOf(page, organizerId)).toBeVisible();
});

test("a person who is not an admin does not get the page's data", async ({ page }, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const answer = await page.request.get("/v1/admin/feature-usage");
  expect(answer.status()).toBe(404);
});
