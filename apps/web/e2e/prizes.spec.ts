import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { expectControlsApart } from "#e2e/layout.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * Winners and results (T-214), in Arabic: the owner adds a prize for the first place and writes their own rules, and the
 * public page shows them with the fixed part. After the end the three steps stand on one line and the page has one button
 * at a time: the owner confirms the places (a player with an open case is named in the question), reads what the reveal
 * does before it happens, and reveals the winners; the page's heading in English.
 */
test("the owner sets a rank prize, confirms the results and reveals the winners", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const eventId = /\/events\/([0-9a-f-]{36})\/quests/.exec(page.url())?.[1];
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const control = `http://127.0.0.1:${CONTROL_PORT}`;

  await page.goto(page.url().replace(/\/quests$/, "/prizes"));
  const prizes = page.getByRole("region", { name: "جوائز الترتيب" });
  await expect(prizes.getByText("لا جوائز ترتيب بعد")).toBeVisible();
  await prizes.getByRole("button", { name: "إضافة جائزة" }).click();
  const prize = page.getByRole("dialog", { name: "جائزة ترتيب جديدة" });
  await prize.getByText("تجربة", { exact: true }).click();
  await prize.getByLabel("الاسم بالعربية", { exact: true }).fill("جولة خلف الكواليس");
  await prize.getByLabel("الاسم بالإنجليزية", { exact: true }).fill("Backstage tour");
  await prize.getByRole("button", { name: "إضافة جائزة" }).click();
  await expect(prize).toHaveCount(0);
  await expect(prizes.getByRole("listitem").filter({ hasText: "جولة خلف الكواليس" })).toContainText(
    "المركز 1",
  );
  const rules = page.getByRole("region", { name: "القواعد الرسمية" });
  await rules.getByRole("link", { name: "قواعدك" }).click();
  const own = page.getByRole("dialog", { name: "قواعدك" });
  await own.getByRole("textbox", { name: "القواعد بالعربية" }).fill("أحضر هويتك عند الاستلام.");
  await own.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(own).toHaveCount(0);
  await expect(rules).toContainText("أحضر هويتك عند الاستلام.");
  const rulesPage = await rules
    .getByRole("link", { name: "صفحة القواعد العامة" })
    .getAttribute("href");

  const live = await request.post(`${control}/event-status`, { data: { eventId, status: "live" } });
  expect(live.status()).toBe(204);
  const prizesPage = page.url();
  await page.goto(rulesPage ?? "");
  await expect(page.getByRole("heading", { name: "القواعد الرسمية", level: 1 })).toBeVisible();
  await expect(
    page.getByText("Apple وGoogle ليستا راعيتين لهذه المسابقة ولا علاقة لهما بها بأي شكل."),
  ).toBeVisible();
  await expect(page.getByText("المركز 1: جولة خلف الكواليس")).toBeVisible();
  await expect(page.getByText("أحضر هويتك عند الاستلام.")).toBeVisible();

  const seeded = await request.post(`${control}/scored`, {
    data: {
      eventId,
      usernames: [`hawk_${tag}`, `owl_${tag}`],
      points: [300, 100],
      flagged: [`owl_${tag}`],
    },
  });
  expect(seeded.status()).toBe(204);
  const ended = await request.post(`${control}/event-status`, {
    data: { eventId, status: "ended" },
  });
  expect(ended.status()).toBe(204);

  await page.goto(prizesPage);
  const now = page.locator("[aria-current=step]");
  await expect(now).toContainText("التأكيد");
  const owl = page.getByRole("listitem").filter({ hasText: `@owl_${tag}` });
  await expect(owl).toContainText("الحالات المفتوحة: 1");
  await expect(page.getByRole("link", { name: "مراجعة الحالات" })).toBeVisible();
  // What the ranking gives is settled: nothing can be added or taken off any more.
  await expect(page.getByRole("button", { name: "إضافة جائزة" })).toHaveCount(0);
  await page.getByRole("button", { name: "تأكيد النتائج" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("حالات مفتوحة على:");
  await expect(confirm).toContainText(`@owl_${tag}`);
  await confirm.getByRole("button", { name: "تأكيد النتائج" }).click();
  await expect(now).toContainText("الإعلان");
  await expect(page.getByRole("link", { name: "مراجعة الحالات" })).toHaveCount(0);

  await page.getByRole("button", { name: "إعلان الفائزين" }).click();
  const reveal = page.getByRole("dialog", { name: "إعلان الفائزين" });
  await expect(reveal.getByRole("region", { name: "ماذا سيحدث" })).toContainText(
    "رسائل إلى الفائزين: 1",
  );
  await reveal.getByRole("button", { name: "إعلان الفائزين" }).click();
  const moment = page.getByRole("dialog", { name: "أُعلن الفائزون!" });
  await expect(moment).toContainText(`@hawk_${tag}`);
  await moment.getByRole("button", { name: "متابعة" }).click();
  await expect(moment).toHaveCount(0);
  await expect(now).toContainText("التسليم1بانتظار الاستلام");
  await expect(page.getByRole("listitem").filter({ hasText: `@hawk_${tag}` })).toContainText(
    "بانتظار الاستلام",
  );
  // The one button opens who still waits, with the desk's place and the last day.
  await page.getByRole("button", { name: "فتح مكتب الجوائز · 1" }).click();
  const desk = page.getByRole("dialog", { name: "مكتب الجوائز" });
  await expect(desk).toContainText("الاستلام حتى");
  await expect(desk.getByRole("link", { name: `@hawk_${tag}` })).toBeVisible();
  await expect(desk.getByRole("link", { name: "في الموقع" })).toBeVisible();
  await desk.getByRole("button", { name: "إغلاق" }).click();
  await expect(desk).toHaveCount(0);

  // A short title with one button and a menu beside it.
  await expect(page.getByRole("button", { name: "فتح مكتب الجوائز · 1" })).toBeVisible();
  await expectControlsApart(page, "ar winners");
  await page.goto(page.url().replace("/ar/", "/en/"));
  await expect(page.getByRole("heading", { name: "Final results", level: 2 })).toBeVisible();
  await expectControlsApart(page, "en winners");
});
