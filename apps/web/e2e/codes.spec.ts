import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { eventOf, makeQuest } from "#e2e/new-event.ts";
import { questRow } from "#e2e/quest-form.ts";

test("prints a QR quest's code, and a new code replaces the printed one after a confirmation", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const TITLE = "ابحث عن المسرح";
  await makeQuest(page, eventOf(page), { ar: TITLE });
  await page.reload();
  await (await openMore(page, TITLE)).getByRole("menuitem", { name: "رمز QR" }).click();

  await expect(page.getByRole("heading", { name: "رموز QR", level: 1 })).toBeVisible();
  const code = page.getByRole("img", { name: `رمز QR، مهمة: «${TITLE}»` });
  await expect(code).toBeVisible();
  // The quest's menu lands on its code, though the codes arrive after the first paint.
  await expect(code).toBeInViewport();
  const take = page.getByRole("button", { name: `تنزيل PNG: ${TITLE}` });
  await expect(take).toBeVisible();
  // On paper there is the code with its words, and nothing to press.
  await page.emulateMedia({ media: "print" });
  await expect(take).toBeHidden();
  await expect(page.getByRole("heading", { name: "رموز QR", level: 1 })).toBeHidden();
  await expect(code).toBeVisible();
  const sign = page.getByRole("listitem").filter({ has: code });
  await expect(sign.locator("strong")).toHaveText(TITLE);
  // What it is for stands on it in both languages.
  await expect(sign.getByText("مهمة", { exact: true })).toBeVisible();
  await expect(sign.getByText("Quest", { exact: true })).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  const [file] = await Promise.all([page.waitForEvent("download"), take.click()]);
  expect(file.suggestedFilename()).toBe(`مهمة - ${TITLE}.png`);
  // Right to left never mirrors a code: a mirrored code does not scan.
  expect(await code.evaluate((svg) => getComputedStyle(svg).transform)).toBe("none");
  await expect(page.getByText("النسخة 1")).toBeVisible();
  const before = await code.locator("path").getAttribute("d");

  await (await openMore(page, TITLE)).getByRole("menuitem", { name: "استبدال الرمز" }).click();
  const asks = page.getByRole("alertdialog");
  await expect(asks.getByRole("heading", { name: `استبدال رمز «${TITLE}»؟` })).toBeVisible();
  await expect(asks.getByRole("button", { name: "إلغاء" })).toBeFocused();
  await asks.getByRole("button", { name: "استبدال الرمز" }).click();
  await expect(
    page.getByText("أنشأنا رمزًا جديدًا. الرمز القديم لم يعد يعمل. اطبعه مجددًا."),
  ).toBeVisible();
  await expect(page.getByText("النسخة 2")).toBeVisible();
  expect(await code.locator("path").getAttribute("d")).not.toBe(before);
});

test("a quest that is scanned from a screen stands under the printed codes, with where it is scanned", async ({
  page,
}, info) => {
  await openBuilder(page, info.project.name);
  const TITLE = "شاشة القاعة";
  await makeQuest(page, eventOf(page), { ar: TITLE }, { verification: ["screen_qr"] });
  await page.reload();
  // Its row says where its code is and leads there.
  const quest = questRow(page, TITLE);
  await quest.getByRole("link", { name: "محطة", exact: true }).click();
  await expect(page.getByRole("heading", { name: "رموز QR", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^بلا رمز مطبوع/, level: 2 })).toBeVisible();
  await expect(quest).toBeInViewport();
  // Nothing else scans it and no station is paired: the evening could not start.
  await expect(quest.getByText("لا جهاز مرتبط", { exact: true })).toBeVisible();
  await expect(quest.getByRole("link", { name: "ربط جهاز" })).toHaveAttribute(
    "href",
    /\/devices\?new=1$/,
  );
  await page.emulateMedia({ media: "print" });
  await expect(quest).toBeHidden();
});

test("a code scanned by a phone camera lands on a page that says to use the app, in either language", async ({
  page,
}) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  const token = "A".repeat(50);
  await page.goto(`/q/${token}`);
  await expect(page).toHaveURL(new RegExp(`/(ar|en)/q/${token}$`));
  await page.goto(`/ar/q/${token}`);
  await expect(
    page.getByRole("heading", { name: "امسح هذا الرمز من تطبيق Questify" }),
  ).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await page.getByRole("link", { name: "التبديل إلى English" }).click();
  await expect(
    page.getByRole("heading", { name: "Scan this code in the Questify app" }),
  ).toBeVisible();
});

test("a hidden category's secret code opens the same page, naming nothing (T-304c)", async ({
  page,
}) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  // The secret code's layout (format 0x05): the page never reads or checks it, so any bytes after the format do.
  const token = Buffer.concat([Buffer.from([0x05]), Buffer.alloc(36, 9)]).toString("base64url");
  await page.goto(`/ar/q/${token}`);
  await expect(
    page.getByRole("heading", { name: "امسح هذا الرمز من تطبيق Questify" }),
  ).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText("فئة");
});
