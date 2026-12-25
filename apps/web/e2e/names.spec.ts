import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";

/**
 * How an event names its players (T-615, FR-1842), on the page of joining: a full name asks for it by itself when the event
 * does not do that yet, the form shows one player as the others and as the team will see them before anything is saved, the
 * setting survives a reload, and the page reads right to left in Arabic with the username kept left to right.
 */

async function openJoining(page: Page, project: string, language: "en" | "ar"): Promise<void> {
  await openBuilder(page, project);
  const eventUrl = page.url().replace(/\/quests$/, "");
  await page.goto(`${eventUrl.replace("/ar/", `/${language}/`)}/joining`);
}

test("a full name asks for itself, is previewed for players and staff, saved and kept", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openJoining(page, info.project.name, "en");
  await expect(page.getByRole("heading", { name: "Link and joining", level: 1 })).toBeVisible();
  const who = page.getByRole("region", { name: "Who can join" });
  const questions = page.getByRole("region", { name: /^Questions when joining/ });
  await expect(questions).toContainText("No questions");
  const setting = who.getByRole("listitem").filter({ hasText: "How names appear" });
  await expect(setting).toContainText("Username");

  await setting.getByRole("link", { name: "How names appear" }).click();
  const names = page.getByRole("dialog", { name: "How names appear" });
  const display = names.getByRole("group", { name: "How names appear" });
  await expect(display.getByRole("radio", { name: "Username" })).toBeChecked();
  const preview = names.getByRole("region", { name: "Row preview" }).getByRole("listitem");
  await expect(preview).toContainText(["@sara_q", "@sara_q"]);

  await display.getByRole("radio", { name: "Both" }).check();
  await expect(names.getByText("Adds a question: Full name")).toBeVisible();
  const audience = names.getByRole("group", { name: "Who sees the full name" });
  await audience.getByRole("radio", { name: "Everyone in the event" }).check();
  await expect(preview).toContainText(["Sara Ahmed", "Sara Ahmed"]);
  await audience.getByRole("radio", { name: "Event staff only" }).check();
  await expect(preview).toContainText(["@sara_q", "Sara Ahmed"]);
  await names.getByRole("button", { name: "Save" }).click();
  await expect(names).toHaveCount(0);
  await expect(setting).toContainText("Both");
  await expect(questions.getByRole("listitem")).toContainText(["Full name"]);

  await page.reload();
  await expect(setting).toContainText("Event staff only");
  await setting.getByRole("link", { name: "How names appear" }).click();
  await expect(display.getByRole("radio", { name: "Both" })).toBeChecked();
  await display.getByRole("radio", { name: "Username" }).check();
  await expect(audience).toHaveCount(0);
  await expect(preview).toContainText(["@sara_q", "@sara_q"]);
});

test("the names read right to left in Arabic, the username kept left to right", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openJoining(page, info.project.name, "ar");
  await page.getByRole("link", { name: "كيف تظهر الأسماء" }).click();
  const names = page.getByRole("dialog", { name: "كيف تظهر الأسماء" });
  const display = names.getByRole("group", { name: "كيف تظهر الأسماء" });
  await expect(display.getByRole("radio", { name: "اسم المستخدم" })).toBeChecked();
  await expect(names.getByRole("listitem")).toContainText(["@sara_q", "@sara_q"]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
