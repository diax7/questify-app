import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";

/**
 * How people come into an event (T-212, T-220), on its page of joining: what is sent out leads to the event's own page; the
 * owner asks a question with a list of answers and invites guests with a tag, then keeps the General category for one
 * answer, for one tag, and gives it back to everyone, in English and Arabic.
 */

async function openJoining(page: Page, project: string): Promise<void> {
  await openBuilder(page, project);
  const eventUrl = page.url().replace(/\/quests$/, "");
  await page.goto(`${eventUrl.replace("/ar/", "/en/")}/joining`);
}

test("the invitation speaks both languages, and its link and code are ready to send", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openJoining(page, info.project.name);
  const invitation = page.getByRole("region", { name: "Join poster", exact: true });
  await expect(invitation).toContainText("Opens after activation");
  const code = await invitation.getByRole("group", { name: "Join code" }).innerText();
  await expect(invitation.getByRole("img", { name: "QR code" })).toBeVisible();
  await expect(invitation).toContainText(`/en/e/${code.trim()}`);
  await invitation.getByRole("button", { name: "العربية" }).click();
  await expect(invitation).toContainText(`/ar/e/${code.trim()}`);
  await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();

  await page.emulateMedia({ media: "print" });
  const poster = page.getByRole("article");
  await expect(poster).toContainText("انضم الآن");
  await expect(poster).toContainText(code.trim());
  await expect(page.getByRole("heading", { level: 1 })).toBeHidden();
});

test("the owner keeps a category for an answer, then for a guest tag", async ({ page }, info) => {
  test.setTimeout(120_000);
  await openJoining(page, info.project.name);

  await page.getByRole("button", { name: "Add a question" }).click();
  const asked = page.getByRole("dialog", { name: "New question" });
  await asked.getByRole("radio", { name: "Your own question" }).check();
  await asked.getByLabel("The answer is chosen from a list", { exact: true }).check();
  await asked.getByRole("button", { name: "Add a question" }).click();
  // The question and its two options, each under its own fields.
  await expect(asked.getByText("Write it in Arabic or English.")).toHaveCount(3);
  await asked.getByLabel("Question in English").fill("Section");
  const choice = (number: number) =>
    asked.getByRole("group", { name: `Option ${number} in English` }).getByLabel("English");
  await choice(1).fill("Women");
  await choice(2).fill("Men");
  await asked.getByRole("button", { name: "Add a question" }).click();
  await expect(asked).toHaveCount(0);
  const question = page.getByRole("listitem").filter({ hasText: "Section" });
  await expect(question).toContainText("Choices: 2");

  await page.getByRole("button", { name: "Add guests" }).click();
  const added = page.getByRole("dialog", { name: "Add guests" });
  const lines = added.getByLabel("Saudi mobile numbers or emails, one per line");
  await lines.fill("0512345678\nnobody");
  await added.getByLabel("Tag for these lines (optional)", { exact: true }).fill("VIP");
  await added.getByRole("button", { name: "Add to the list" }).click();
  await expect(added.getByText(/^Not added: 1\./)).toBeVisible();
  await expect(lines).toHaveValue("nobody");
  await lines.fill("guest@example.com");
  await added.getByRole("button", { name: "Add to the list" }).click();
  await expect(added).toHaveCount(0);
  await expect(page.getByRole("region", { name: /^Guest list 2/ })).toContainText("VIP");

  const seen = page.getByRole("region", { name: "Who sees what" });
  await expect(seen).toContainText("Everyone sees everything");
  await seen.getByRole("button", { name: "Keep for a group" }).click();
  const kept = page.getByRole("dialog", { name: "Keep for a group" });
  await kept.getByRole("button", { name: "Save" }).click();
  await expect(kept.getByText("Choose at least one group")).toBeVisible();
  await kept.getByRole("checkbox", { name: "Women" }).check();
  await kept.getByRole("button", { name: "Save" }).click();
  const general = seen.getByRole("listitem").filter({ hasText: "General" });
  await expect(general).toContainText("For players who answered Section: Women");
  await expect(general).toContainText("Match now: 0");

  await general.getByRole("link", { name: "General" }).click();
  const change = page.getByRole("dialog", { name: "General" });
  await change.getByRole("radio", { name: "By a guest list tag" }).check();
  await change.getByRole("checkbox", { name: "VIP (2)" }).check();
  await change.getByRole("button", { name: "Save" }).click();
  await expect(general).toContainText("For guests tagged: vip");

  await page.goto(page.url().replace("/en/", "/ar/"));
  const arabic = page.getByRole("region", { name: "من يرى ماذا" });
  await expect(arabic).toContainText("للمدعوين بوسم: vip");
  await (await openMore(page, "عام")).getByRole("menuitem", { name: "إتاحة للجميع" }).click();
  await expect(arabic).toContainText("الجميع يرى كل شيء");
});
