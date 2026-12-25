import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's full-name allow-list (FR-1779, ADR-817), desktop and phone: an admin allows a word, finds it with the
 * search and the language, and stops allowing it after one question; a list word is refused with the API's reason; the
 * Arabic page reads right to left.
 */
test("an admin allows, finds and removes a name word, and sees a list word refused; the Arabic page reads right to left", async ({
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
  await page.goto("/en/console/name-allow");
  await expect(page.getByRole("heading", { name: "Allowed name words", level: 1 })).toBeVisible();

  // What is refused is said under the field, and the word stays there to be changed.
  await main.getByRole("button", { name: "Allow word" }).click();
  const dialog = page.getByRole("dialog", { name: "Allow word" });
  const field = dialog.getByLabel("Word", { exact: true });
  for (const [typed, says] of [
    ["fuck", "That word is on the blocked list or too close to one"],
    ["fuuucks", "Ask the technical team to add a real name."],
  ] as const) {
    await field.fill(typed);
    await dialog.getByRole("button", { name: "Allow word" }).click();
    await expect(dialog).toContainText(says);
    await expect(field).toHaveValue(typed);
  }
  await field.fill(word);
  await dialog.getByRole("button", { name: "Allow word" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Word allowed.")).toBeVisible();

  await main.getByRole("searchbox", { name: "Word" }).fill(word);
  await main.getByRole("button", { name: "Search", exact: true }).click();
  const line = main.getByRole("listitem").filter({ hasText: word });
  await expect(line).toHaveCount(1);
  await expect(line).toContainText("English");
  const languages = main.getByRole("combobox", { name: "Language" });
  await languages.selectOption({ label: "Arabic" });
  await expect(line).toHaveCount(0);
  await languages.selectOption({ label: "English" });
  await line.getByRole("button", { name: `Remove: ${word}` }).click();
  const asking = page.getByRole("alertdialog", { name: /^Stop allowing / });
  await asking.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText("Word no longer allowed.")).toBeVisible();
  await expect(line).toHaveCount(0);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  await page.goto("/ar/console/name-allow");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(
    page.getByRole("heading", { name: "كلمات مسموحة في الأسماء", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "السماح بالكلمة" })).toBeVisible();
});
