import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";
import { openForm, questRow } from "#e2e/quest-form.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * Questify's moderation (T-705b, FR-1404, FR-1414), desktop and phone: a reported quest is in the queue; the admin
 * opens it, unpublishes it with a reason and a note in one dialog, its reports close, and the event's quest list shows the
 * organizer why; the admin publishes it again. The cases to review open, and the Arabic queue reads right to left.
 */
test("an admin unpublishes a reported quest and the organizer sees why", async ({ page }, info) => {
  test.setTimeout(150_000);
  await openBuilder(page, info.project.name);
  const questsUrl = page.url();
  const eventId = questsUrl.split("/").at(-2) ?? "";
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
  const title = `Rude quest ${info.project.name} ${Date.now() % 1e6}`;
  const reporter = `rep_${info.project.name.slice(0, 3)}_${Date.now() % 1e6}`;
  const seeded = await page.request.post(`${CONTROL}/reported`, {
    data: { eventId, nameEn: title, usernames: [reporter] },
  });
  expect(seeded.status()).toBe(204);

  await page.goto("/en/console/reports");
  await expect(page.getByRole("heading", { name: "Reports", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  const targetUrl = page.url();
  const reports = page.getByRole("list", { name: "Reports" }).getByRole("listitem");
  await expect(reports).toContainText(`@${reporter}`);

  // The dialog is the only question; what is missing is said under its fields and nothing is sent.
  await page.getByRole("button", { name: "Unpublish the quest" }).click();
  const taking = page.getByRole("alertdialog", { name: /^Unpublish / });
  const go = taking.getByRole("button", { name: "Unpublish", exact: true });
  await go.click();
  await expect(taking.getByText("10 to 300 characters.")).toBeVisible();
  await expect(taking.getByLabel("Reason")).toBeFocused();
  await taking.getByLabel("Reason").selectOption({ label: "Offensive" });
  await taking.getByLabel("Note the organizer sees").fill("The title insults a group.");
  await go.click();
  await expect(taking).toBeHidden();
  await expect(page.getByText("The title insults a group.")).toBeVisible();
  await expect(reports).toContainText("Unpublished");
  await expect(page.getByRole("button", { name: /^(Dismiss|Close the reports)/ })).toHaveCount(0);

  // The list says that it is off and what Questify wrote; the quest itself says why.
  await page.goto(questsUrl);
  await expect(questRow(page, title)).toContainText("The title insults a group.");
  const held = await openForm(page, title);
  await expect(held.getByText("ألغى فريق Questify نشر هذا: مسيء.", { exact: false })).toBeVisible();

  await page.goto(targetUrl);
  await page.getByRole("button", { name: "Publish again" }).click();
  const giving = page.getByRole("dialog", { name: /^Publish .* again\?$/ });
  await giving.getByLabel("Internal note").fill("The organizer fixed the title.");
  await giving.getByRole("button", { name: "Publish again" }).click();
  await expect(giving).toBeHidden();
  await expect(page.getByText("The title insults a group.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Unpublish the quest" })).toBeVisible();

  await page.goto("/en/console/flags");
  await expect(page.getByRole("heading", { name: "Cases to review", level: 1 })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  await page.goto("/ar/console/reports");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "البلاغات", level: 1 })).toBeVisible();
});
