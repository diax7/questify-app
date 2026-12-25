import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's word lists (T-705, FR-1779), desktop and phone: none of the words is on the page before a search; an admin
 * adds one, finds it, and removes it after one question; the Arabic page reads right to left.
 */
test("an admin adds, finds and removes a list word; the Arabic page reads right to left", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const eventId = page.url().split("/").at(-2) ?? "";
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
  const word = `zq${Date.now().toString(36).replace(/[0-9]/g, "x")}`;
  const main = page.getByRole("main");
  await page.goto("/en/console/word-lists");
  await expect(page.getByRole("heading", { name: "Word lists", level: 1 })).toBeVisible();
  await expect(main.getByRole("listitem")).toHaveCount(0);
  await expect(main.getByRole("searchbox", { name: "Word" })).toBeFocused();

  await main.getByRole("button", { name: "Add word" }).click();
  const dialog = page.getByRole("dialog", { name: "Add word" });
  // Pressing it with nothing typed says what is missing, under the field.
  await dialog.getByRole("button", { name: "Add word" }).click();
  await expect(dialog).toContainText("Type at least 2 letters.");
  await expect(dialog.getByLabel("Word", { exact: true })).toBeFocused();
  await dialog.getByLabel("Word", { exact: true }).fill(word);
  await expect(dialog.getByRole("radio", { name: "English" })).toBeChecked();
  await dialog.getByRole("button", { name: "Add word" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Word added.")).toBeVisible();

  await main.getByRole("searchbox", { name: "Word" }).fill(word);
  await main.getByRole("button", { name: "Search", exact: true }).click();
  const line = main.getByRole("listitem").filter({ hasText: word });
  await expect(line).toHaveCount(1);
  await expect(line).toContainText("Whole word");
  await line.getByRole("button", { name: `Remove: ${word}` }).click();
  const asking = page.getByRole("alertdialog", { name: /^Remove / });
  await expect(asking).toContainText("Usernames may hold it again.");
  await asking.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText("Word removed.")).toBeVisible();
  await expect(line).toHaveCount(0);
  // Nothing is left of that search: one press brings every word back.
  await expect(main.getByText("No matches")).toBeVisible();
  await main.getByRole("button", { name: "Clear the search" }).click();
  await expect(main.getByRole("searchbox", { name: "Word" })).toHaveValue("");
  await expect(main.getByText("No matches")).toHaveCount(0);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  await page.goto("/ar/console/word-lists");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "قوائم الكلمات", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "أسماء محجوزة" })).toBeVisible();
});
