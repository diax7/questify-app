import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's legal documents and help articles (T-707, FR-1781, FR-1782), desktop and phone, English and Arabic. Only
 * the player documents are published here: a new organizer document would hold every organizer the other specs made. The
 * database is shared by the runs, so each project publishes its own, later version (seconds since the epoch) and writes its
 * own help article.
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

/** A version in a sentence of the page: signs nobody sees keep it in its own direction. */
const saying = (before: string, version: string, after = ""): RegExp =>
  new RegExp(`${before} .?${version.replaceAll(".", "\\.")}.?${after}`);

test("in English a new version of the guidelines is published, in force at once, and a lower one is refused", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/legal");
  await expect(page.getByRole("heading", { name: "Legal and help", level: 1 })).toBeVisible();
  const rows = page.getByRole("list", { name: /^(Players|Organizers)$/ }).getByRole("listitem");
  await expect(rows).toHaveCount(6);

  const now = new Date();
  const version = [
    (now.getUTCFullYear() - 2000) * 100 + now.getUTCMonth() + 1,
    now.getUTCDate() * 100 + now.getUTCHours(),
    now.getUTCMinutes() * 100 + now.getUTCSeconds(),
  ].join(".");
  const row = rows.filter({ hasText: "Community guidelines" });
  const drawer = page.getByRole("dialog", { name: "New version of Community guidelines" });
  const publish = drawer.getByRole("button", { name: "Publish version" });
  const asked = page.getByRole("alertdialog", {
    name: saying("Publish .?Community guidelines.?, version", version, "\\?"),
  });
  await row.getByRole("button", { name: "New version of Community guidelines" }).click();
  await drawer.getByLabel("Version number").fill("v1");
  await publish.click();
  await expect(drawer.getByText("Write a version like 1.2.")).toBeVisible();
  await expect(drawer.getByLabel("Version number")).toBeFocused();
  await drawer.getByLabel("Version number").fill(version);
  await drawer
    .getByLabel("Arabic text")
    .fill("## إرشادات المجتمع\n\nكن لطيفًا مع {{PLACE_TO_FILL}}.");
  await drawer.getByLabel("English text").fill("## Community guidelines\n\nBe kind.");
  await publish.click();
  // A place nobody filled in yet is named under its text, and nothing is asked or sent.
  await expect(drawer.getByText("Fill these places in the text first")).toContainText(
    "PLACE_TO_FILL",
  );
  await drawer.getByLabel("Arabic text").fill("## إرشادات المجتمع\n\nكن لطيفًا.");
  await publish.click();
  await asked.getByRole("button", { name: "Publish version" }).click();
  await expect(page.getByText(saying("Version", version, " published"))).toBeVisible();
  await expect(drawer).toBeHidden();
  await expect(row).toContainText(version);
  await expect(row).not.toContainText("Not published");

  await page.goto("/en/legal/community_guidelines");
  await expect(page.getByText(`Version ${version} · `)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Community guidelines" })).toBeVisible();
  await expect(page.getByText("Be kind.")).toBeVisible();
  await page.goto("/ar/legal/community_guidelines");
  await expect(page.getByText("كن لطيفًا.")).toBeVisible();

  // The drawer has an address of its own, and the API's refusal stands under the version.
  await page.goto("/en/console/legal?edit=community_guidelines");
  await drawer.getByRole("button", { name: "Fill with the current text" }).click();
  await expect(drawer.getByLabel("English text")).toHaveValue(/Be kind\./);
  await drawer.getByLabel("Version number").fill("1");
  await publish.click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Publish version" }).click();
  await expect(drawer.getByText("The version must be later than the one in force.")).toBeVisible();
  await expect(drawer.getByLabel("English text")).toHaveValue(/Be kind\./);
  await expectNoSidewaysScroll(page);
});

test("in Arabic the help article of one language shows to both readers, marked for the other", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const question = `Where is the desk ${info.project.name} ${Date.now()}?`;
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/legal");
  await expect(page.getByRole("heading", { name: "الوثائق والمساعدة", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: "المساعدة والأسئلة الشائعة" }).click();

  await page.getByRole("button", { name: "مقال جديد" }).click();
  const drawer = page.getByRole("dialog", { name: "مقال جديد" });
  await drawer.getByLabel("السؤال بالإنجليزية").fill(question);
  await drawer.getByLabel("الجواب بالإنجليزية").fill("At the main gate.");
  await drawer.getByLabel("القسم", { exact: true }).selectOption({ label: "المشكلات" });
  await expect(drawer.getByRole("checkbox", { name: "يظهر للجميع" })).toBeChecked();
  await drawer.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(drawer).toBeHidden();
  const listed = page.getByRole("listitem").filter({ hasText: question });
  await expect(listed).toContainText("المشكلات");
  await expect(listed).toContainText("بالإنجليزية فقط");

  await page.goto("/ar/help");
  const article = page.getByRole("article").filter({ hasText: question });
  await expect(article).toBeVisible();
  await expect(article.getByText("متاح بالإنجليزية فقط")).toBeVisible();
  await expect(article).toHaveAttribute("dir", "ltr");
  await page.goto("/en/help");
  const english = page.getByRole("article").filter({ hasText: question });
  await expect(english).toBeVisible();
  await expect(english.getByText("Only in English")).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  // Its row hides it; the bar below keeps the change until it is saved.
  await page.goto("/ar/console/legal?tab=faq");
  await page.getByRole("checkbox", { name: `إظهار ${question}` }).click();
  await page.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(page.getByText("حُفظت", { exact: true })).toBeVisible();
  await page.goto("/en/help");
  await expect(page.getByText(question)).toHaveCount(0);
});
