import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { MORE_OPTIONS, addQuest, newQuest, openFold, openForm, save } from "#e2e/quest-form.ts";

/**
 * NFC tags on the dashboard (T-308), in Arabic: a scan quest with its NFC tag ticked keeps its QR ticked and locked,
 * saves, and its menu leads to its tags, empty until an operator writes one from the app, and still does once NFC is
 * switched off. A tag tapped outside the app lands on a page that says to tap it from the scanner, in either language.
 */
test("ticks an NFC tag beside the QR and opens the quest's tags", async ({ page }, info) => {
  test.setTimeout(60_000);
  await openBuilder(page, info.project.name);
  const form = await newQuest(page, "scan_qr", "بوابة البرج");
  await openFold(form, MORE_OPTIONS);
  const qr = form.getByRole("checkbox", { name: "مسح رمز مهمة بالجوال" });
  await qr.uncheck();
  await form.getByRole("checkbox", { name: "مسح رمز لاعب في المحطة" }).check();
  await form.getByRole("checkbox", { name: "لمس بطاقة NFC بالجوال" }).check();
  await expect(qr).toBeChecked();
  await expect(qr).toBeDisabled();
  await addQuest(form);

  const openTags = async (): Promise<void> =>
    (await openMore(page, "بوابة البرج")).getByRole("menuitem", { name: "بطاقات NFC" }).click();
  await openTags();
  const tags = page.getByRole("dialog", { name: "بوابة البرج" });
  await expect(tags.getByRole("heading", { name: "بطاقات NFC" })).toBeVisible();
  await expect(tags).toContainText("بطاقة أساسية: يمكن نسخها مثل رمز QR المطبوع.");
  await expect(tags.getByText("لا بطاقات بعد. تُكتب من التطبيق.")).toBeVisible();
  // Nothing to take back yet, so nothing offers it.
  await expect(tags.getByRole("button", { name: /^إجراءات أخرى/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(tags).toHaveCount(0);

  // Tags already on a wall are still there to revoke when the quest stops taking them.
  const off = await openForm(page, "بوابة البرج");
  await openFold(off, MORE_OPTIONS);
  await off.getByRole("checkbox", { name: "لمس بطاقة NFC بالجوال" }).uncheck();
  await save(off);
  await openTags();
  await expect(tags.getByText("بطاقات NFC متوقفة")).toBeVisible();
});

test("a tag tapped outside the app lands on a page that says to tap it from the app", async ({
  page,
}) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  const token = Buffer.concat([Buffer.from([0x06]), Buffer.alloc(36, 9)]).toString("base64url");
  await page.goto(`/t/${token}`);
  await expect(page).toHaveURL(new RegExp(`/(ar|en)/t/${token}$`));
  await page.goto(`/ar/t/${token}`);
  await expect(page.getByRole("heading", { name: "بطاقة Questify" })).toBeVisible();
  await expect(page.getByText("المس هذه البطاقة من الماسح داخل تطبيق Questify.")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await page.getByRole("link", { name: "التبديل إلى English" }).click();
  await expect(page.getByRole("heading", { name: "A Questify tag" })).toBeVisible();
});
