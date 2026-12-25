import { expect, test, type Locator, type Page } from "@playwright/test";
import { formatLocalMonth } from "@questify/shared";
import { openBuilder } from "#e2e/builder.ts";
import { openFromMenu } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's Ranking seasons (T-408c, FR-1786, ADR-323), desktop and phone, Arabic and English. The database is
 * shared by both runs, so each run seeds its own players and its own past months (by project and test), which keeps
 * the counts of those months exact; the current month gets two players per test (eight in all, so they all stay in its
 * top 10) and is only checked for their order. Players are put straight on a board, as the XP writer would have left it.
 */

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function asAdmin(page: Page, project: string): Promise<void> {
  await openBuilder(page, project);
  const eventId = page.url().split("/").at(-2) ?? "";
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
}

/**
 * New players, one per entry of `points`, on the board `monthsAgo` months back (0: this month) and with that XP as
 * their lifetime XP; answers that month and the players' levels, in order.
 */
async function seedBoard(
  page: Page,
  tag: string,
  monthsAgo: number,
  points: readonly number[],
): Promise<{ month: string; names: string[]; levels: number[] }> {
  const names = points.map((_, index) => `szn_${tag}_${String(index + 1)}`);
  const response = await page.request.post(`${CONTROL}/season-board`, {
    data: { usernames: names, points, monthsAgo },
  });
  expect(response.status()).toBe(200);
  const { month, levels } = (await response.json()) as { month: string; levels: number[] };
  return { month, names, levels };
}

/** `YYYY-MM` moved back by whole months. */
function monthsBefore(month: string, count: number): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year ?? 0, (number ?? 1) - 1 - count, 1)).toISOString().slice(0, 7);
}

/** The row of a month in the list of seasons. */
const seasonOf = (page: Page, month: string): Locator =>
  page
    .getByRole("list", { name: /^(Ranking seasons|مواسم الترتيب)$/ })
    .getByRole("listitem")
    .filter({ hasText: month });
/** The top ten under an open month. */
const topOf = (page: Page, month: string): Locator =>
  page
    .getByRole("list", { name: new RegExp(`^(Top 10 in|أفضل 10 في) ${month}$`) })
    .getByRole("listitem");
/** Names a month ("2026-12") the way the page does in one language. */
const monthIn =
  (language: "ar" | "en") =>
  (month: string): string =>
    formatLocalMonth(month, language);
const usernamesIn = (top: Locator): Promise<string[]> => top.locator("strong").allTextContents();
const called = (names: readonly string[]): string[] => names.map((name) => `@${name}`);

test("in Arabic an admin opens the current month, then a past month's top 10, and an empty month opens nothing", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  const mine = info.project.name;
  const monthsAgo = mine === "phone" ? 3 : 2;
  const now = await seedBoard(page, `${mine}_now_ar`, 0, [9300, 9200]);
  const past = await seedBoard(page, `${mine}_old_ar`, monthsAgo, [5000, 4000, 3000]);
  const label = monthIn("ar");

  await page.goto("/ar/console");
  await openFromMenu(page, "مواسم الترتيب");
  await expect(page.getByRole("heading", { name: "مواسم الترتيب", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  // It opens on the current month, newest first, with its top players in order.
  const current = seasonOf(page, label(now.month));
  const ranking = topOf(page, label(now.month));
  await expect(
    page.getByRole("list", { name: "مواسم الترتيب" }).getByRole("listitem").first(),
  ).toContainText(label(now.month));
  await expect(current).toContainText("الحالي");
  await expect(current.getByRole("button")).toHaveAttribute("aria-expanded", "true");
  await expect(ranking.first()).toBeVisible();
  const seeded = called(now.names);
  expect((await usernamesIn(ranking)).filter((name) => seeded.includes(name))).toEqual(seeded);
  const first = ranking.filter({ hasText: now.names[0] ?? "" });
  await expect(first).toContainText(/9\D?300 XP/);
  await expect(first).toContainText(`المستوى الإجمالي: ${String(now.levels[0])}`);
  await expectNoSidewaysScroll(page);

  // A past month has its own count and top 10; opening it closes the current one.
  const old = seasonOf(page, label(past.month));
  const before = topOf(page, label(past.month));
  await expect(old).toContainText("اللاعبون في الترتيب: 3");
  await expect(before).toHaveCount(0);
  await old.getByRole("button").click();
  await expect(old.getByRole("button")).toHaveAttribute("aria-expanded", "true");
  await expect(current.getByRole("button")).toHaveAttribute("aria-expanded", "false");
  await expect(ranking).toHaveCount(0);
  await expect(before).toHaveCount(3);
  expect(await usernamesIn(before)).toEqual(called(past.names));
  await expect(before.first()).toContainText(/5\D?000 XP/);
  await expectNoSidewaysScroll(page);

  // A month nobody played is listed with no players, and there is nothing to open.
  const quiet = seasonOf(page, label(monthsBefore(now.month, 1)));
  await expect(quiet).toContainText("اللاعبون في الترتيب: 0");
  await expect(quiet.getByRole("button")).toHaveCount(0);

  // Closing the open month leaves every month closed.
  await old.getByRole("button").click();
  await expect(page.getByRole("main").getByRole("button", { expanded: true })).toHaveCount(0);
});

test("in English the page is read only, marks the current month and shows a past top 10", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  const mine = info.project.name;
  const monthsAgo = mine === "phone" ? 5 : 4;
  const now = await seedBoard(page, `${mine}_now_en`, 0, [9600, 9500]);
  const past = await seedBoard(page, `${mine}_old_en`, monthsAgo, [800, 700, 600]);
  const label = monthIn("en");

  await page.goto("/en/console/seasons");
  await expect(page.getByRole("heading", { name: "Ranking seasons", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /reset/i })).toHaveCount(0);

  const current = seasonOf(page, label(now.month));
  await expect(current.getByText("Current", { exact: true })).toBeVisible();
  await expect(topOf(page, label(now.month)).filter({ hasText: now.names[0] ?? "" })).toContainText(
    /9\D?600 XP/,
  );
  await expectNoSidewaysScroll(page);

  const old = seasonOf(page, label(past.month));
  await expect(old).toContainText("Ranked players: 3");
  await expect(old.getByText("Current", { exact: true })).toHaveCount(0);
  await old.getByRole("button").click();
  const before = topOf(page, label(past.month));
  await expect(before).toHaveCount(3);
  expect(await usernamesIn(before)).toEqual(called(past.names));
  await expect(before.nth(2)).toContainText("600 XP");
  await expect(before.nth(2)).toContainText(`Lifetime level: ${String(past.levels[2])}`);
  await expectNoSidewaysScroll(page);

  // The menu links to the page.
  await page.goto("/en/console");
  await openFromMenu(page, "Ranking seasons");
  await expect(page).toHaveURL(/\/en\/console\/seasons$/);
});

test("an organizer who is not a Questify admin does not find the page", async ({ page }, info) => {
  await openBuilder(page, info.project.name);
  const response = await page.goto("/ar/console/seasons");
  expect(response?.status()).toBe(404);
});
