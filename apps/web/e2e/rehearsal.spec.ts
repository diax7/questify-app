import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";

/**
 * "Try on your phone" (T-211, FR-1721) on a new draft's page: the code the team joins the rehearsal with, as a picture to
 * scan and in words, and a new one after a confirmation, in Arabic; the same in English. Deleting what the rehearsal left
 * is offered only once it has left something.
 */
test("the owner reads the rehearsal code and changes it after confirming", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await page.goto(page.url().replace(/\/quests$/, ""));
  const card = page.getByRole("region", { name: "البروفة على الجوال" });
  const code = card.getByText(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  await expect(code).toBeVisible();
  await expect(card.getByRole("img", { name: "رمز QR", exact: true })).toBeVisible();
  const first = (await code.textContent()) ?? "";
  await expect(card.getByText("حسابات البروفة: 0 من 25")).toBeVisible();

  const menu = await openMore(page, "البروفة على الجوال");
  await expect(menu.getByRole("menuitem", { name: "حذف بيانات البروفة" })).toHaveCount(0);
  await menu.getByRole("menuitem", { name: "تغيير الرمز" }).click();
  const asking = page.getByRole("alertdialog", { name: "تغيير الرمز؟" });
  await expect(asking).toContainText("سيتوقف الرمز القديم فورًا.");
  await asking.getByRole("button", { name: "تغيير الرمز" }).click();
  await expect(page.getByText("تغيّر الرمز", { exact: true })).toBeVisible();
  await expect(code).not.toHaveText(first);

  const second = (await code.textContent()) ?? "";
  await page.goto(page.url().replace("/ar/", "/en/"));
  const same = page.getByRole("region", { name: "Try on your phone" });
  await expect(same.getByText(second, { exact: true })).toBeVisible();
  await expect(same.getByRole("button", { name: "Copy code" })).toBeVisible();
});
