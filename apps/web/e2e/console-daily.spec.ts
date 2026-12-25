import { expect, test, type Locator, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CHANGED_MEANWHILE, colleague, heldBy } from "#e2e/colleague.ts";
import { menuLink, openFromMenu, openMore } from "#e2e/nav.ts";
import { CONTROL_PORT, WEB_ORIGIN } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's daily content (T-406c, FR-732, FR-1733, FR-1811, FR-1814). The database is shared by the desktop and
 * phone runs, so each run uses its own words and takes the next free period; the cadence test puts the cadence back
 * where it found it. Content here is never started (the current period is already frozen), so every step is allowed.
 */

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function asAdmin(page: Page, project: string): Promise<void> {
  await openBuilder(page, project);
  const eventId = page.url().split("/").at(-2) ?? "";
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
}

/** A part of the page by its heading. */
const part = (page: Page, name: string | RegExp): Locator => page.getByRole("region", { name });

/** Adds a bank question in Arabic: two answers, the first one right. */
async function addQuestion(page: Page, prompt: string): Promise<void> {
  await page.getByRole("button", { name: "سؤال جديد" }).click();
  const drawer = page.getByRole("dialog", { name: "سؤال جديد" });
  const write = (label: string, text: string) =>
    drawer.getByLabel(label, { exact: true }).fill(text);
  await write("السؤال بالعربية", prompt);
  await write("السؤال بالإنجليزية", `${prompt} (en)`);
  await write("الخيار 1 بالعربية", "الرياض");
  await write("الخيار 1 بالإنجليزية", "Riyadh");
  await write("الخيار 2 بالعربية", "جدة");
  await write("الخيار 2 بالإنجليزية", "Jeddah");
  await drawer.getByRole("button", { name: "حفظ السؤال" }).click();
  await expect(drawer).toBeHidden();
  await expect(part(page, "بنك الأسئلة").getByRole("link", { name: prompt })).toBeVisible();
}

test("an admin fills the bank, schedules a sponsored challenge and takes it out again", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  const tag = `${info.project.name}-${Date.now()}`;

  // Nothing is scheduled, so the menu counts what is missing beside Content.
  await page.goto("/ar/console");
  await expect(await menuLink(page, "المحتوى")).toHaveAccessibleName(/\(بانتظارك: \d+\)$/);
  await openFromMenu(page, "المحتوى");
  await expect(page.getByRole("heading", { name: "المحتوى", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const schedule = part(page, "الجدول");
  await expect(schedule.getByText("لا شيء في الجدول")).toBeVisible();
  // The current week has started: it says so and offers no action at all.
  const current = schedule.getByRole("listitem").first();
  await expect(current).toContainText("لا تحدي في هذا الأسبوع");
  await expect(current).toContainText("بدأ");
  await expect(current.getByRole("button")).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  // A question that is not complete says so under its fields before anything is sent.
  await page.getByRole("button", { name: "سؤال جديد" }).click();
  const fresh = page.getByRole("dialog", { name: "سؤال جديد" });
  await fresh.getByRole("button", { name: "حفظ السؤال" }).click();
  await expect(fresh.getByText("اكتبه بالعربية أو الإنجليزية.")).toHaveCount(2);
  await expect(fresh.getByLabel("السؤال بالعربية", { exact: true })).toBeFocused();
  await expectNoSidewaysScroll(page);
  await fresh.getByRole("button", { name: "إغلاق" }).click();
  await expect(fresh).toBeHidden();

  const prompts = [1, 2, 3, 4].map((place) => `سؤال ${tag} ${String(place)}`);
  for (const prompt of prompts) {
    await addQuestion(page, prompt);
  }
  const [first = "", second = "", third = "", spare = ""] = prompts;
  const bank = part(page, "بنك الأسئلة");
  const inBank = (prompt: string) => bank.getByRole("listitem").filter({ hasText: prompt });
  await expect(inBank(first)).toContainText("✓ الرياض");
  await expectNoSidewaysScroll(page);

  // Retiring asks first, and is for good.
  await (await openMore(page, spare)).getByRole("menuitem", { name: "إيقاف السؤال" }).click();
  const question = page.getByRole("alertdialog", { name: "إيقاف السؤال نهائيًا؟" });
  await question.getByRole("button", { name: "إيقاف السؤال" }).click();
  await expect(page.getByText("أُوقف السؤال.")).toBeVisible();
  await expect(inBank(spare)).toContainText("متوقف");
  await expect(inBank(spare).getByRole("button")).toHaveCount(0);

  // The next free period: three questions, and a sponsor, whose name in one language stands for both.
  await schedule
    .getByRole("button", { name: /^اختيار الأسئلة/ })
    .first()
    .click();
  const drawer = page.getByRole("dialog", { name: /^تحدي / });
  for (const [place, prompt] of [first, second, third].entries()) {
    await drawer
      .getByLabel(`السؤال ${String(place + 1)}`, { exact: true })
      .selectOption({ label: prompt });
  }
  await drawer.getByLabel("اسم الراعي بالعربية (اختياري)").fill("شركة النخيل");
  await expect(drawer.getByText("بالعربية فقط")).toBeVisible();
  await expect(drawer.getByLabel("اسم الراعي بالإنجليزية (اختياري)")).toHaveAttribute(
    "placeholder",
    /شركة النخيل/,
  );
  await expectNoSidewaysScroll(page);
  await drawer.getByRole("button", { name: "حفظ التحدي" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByText("حُفظ التحدي.")).toBeVisible();
  const saved = schedule.getByRole("listitem").filter({ hasText: first });
  await expect(saved).toContainText("الراعي: شركة النخيل");
  // Its questions are used now: they offer nothing in the bank any more.
  await expect(inBank(first).getByRole("button")).toHaveCount(0);
  // One period further on is no cover for today: the page still says that nothing is ready.
  await expect(schedule.getByText("لا شيء في الجدول")).toBeVisible();

  // Taken out again, the questions are free for another period.
  const period = (await saved.getByRole("link").innerText()).replaceAll(/\s+/g, " ");
  await (await openMore(page, period)).getByRole("menuitem", { name: "إزالة" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "إزالة" }).click();
  await expect(page.getByText("أُزيل من الجدول")).toBeVisible();
  await expect(saved).toHaveCount(0);
  await expect(inBank(first).getByRole("button")).toHaveCount(1);
});

test("the challenge period changes from tomorrow, and asking for the current one drops the change", async ({
  page,
}, info) => {
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/content");
  const dialog = page.getByRole("dialog", { name: "مدة تحدي اليوم" });
  const change = async (length: string) => {
    await page.getByRole("button", { name: "مدة تحدي اليوم" }).click();
    await dialog.getByText(length, { exact: true }).click();
    await dialog.getByRole("button", { name: "تغيير المدة من الغد" }).click();
    await expect(dialog).toBeHidden();
  };
  await page.getByRole("button", { name: "مدة تحدي اليوم" }).click();
  await expect(dialog.getByRole("radio", { name: "أسبوع من الأحد إلى السبت" })).toBeChecked();
  await dialog.getByRole("button", { name: "إلغاء" }).click();

  await change("يوم واحد");
  await expect(page.getByText(/حُفظ التغيير\. يسري من/)).toBeVisible();
  await page.getByRole("button", { name: "مدة تحدي اليوم" }).click();
  await expect(dialog.getByText(/^اعتبارًا من .* تصبح المدة: يوم واحد\.$/)).toBeVisible();
  await dialog.getByRole("button", { name: "إلغاء" }).click();

  await change("أسبوع من الأحد إلى السبت");
  await expect(page.getByText("هذه هي المدة الحالية. لم يتغيّر شيء.")).toBeVisible();
  await page.getByRole("button", { name: "مدة تحدي اليوم" }).click();
  await expect(dialog.getByRole("radio", { name: "أسبوع من الأحد إلى السبت" })).toBeChecked();
  await expect(dialog.getByText(/^اعتبارًا من /)).toHaveCount(0);
});

const WORDS = {
  desktop: { en: "alpha", ar: "مكتبة", list: ["audio", "tales", "stare"], prefix: "aud" },
  phone: { en: "omega", ar: "حديقة", list: ["raise", "adieu", "miles"], prefix: "rai" },
} as const;

test("in English an admin sets the daily words, imports a guess list and searches it", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const mine = info.project.name === "phone" ? WORDS.phone : WORDS.desktop;
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/content");
  await page.getByRole("button", { name: /^Word bank/ }).click();
  const words = part(page, "Daily words");
  await expect(words.getByText("Nothing scheduled")).toBeVisible();
  const rows = words.getByRole("row");

  // The current period has started: it offers no action at all.
  await expect(rows.nth(1)).toContainText("No word");
  await expect(rows.nth(1).locator("a, button")).toHaveCount(0);

  const without = (language: string) =>
    rows.filter({
      has: page.getByRole("button", { name: new RegExp(`^Add: ${language} word on `) }),
    });
  // The period is found again by its dates once it no longer has a free place.
  const dates = await without("Arabic").first().getByRole("rowheader").innerText();
  const period = rows.filter({ hasText: dates });
  const drawer = page.getByRole("dialog", { name: /^Words for / });
  const arabic = drawer.getByLabel("Arabic word (5 letters)");
  const english = drawer.getByLabel("English word (5 letters)");
  const save = drawer.getByRole("button", { name: "Save", exact: true });

  // A word of the wrong length is named under its field before anything is sent.
  await period.getByRole("button", { name: /^Add: Arabic/ }).click();
  await arabic.fill("كتب");
  await save.click();
  await expect(
    drawer.getByText("A daily word is exactly 5 letters of its language."),
  ).toBeVisible();
  await expect(arabic).toBeFocused();
  await arabic.fill(mine.ar);
  await english.fill(mine.en);
  await save.click();
  await expect(drawer).toBeHidden();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(period).toContainText(mine.ar);
  await expect(period).toContainText(mine.en);
  await expectNoSidewaysScroll(page);

  // A word is a daily word once: the same English word in another period is refused under its field.
  await without("English")
    .filter({ hasNotText: dates })
    .first()
    .getByRole("button", { name: /^Add: English/ })
    .click();
  await english.fill(mine.en);
  await save.click();
  await expect(
    drawer.getByText("That word was already a daily word. A word is used once."),
  ).toBeVisible();
  await drawer.getByRole("button", { name: "Close" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Discard" }).click();
  await expect(drawer).toBeHidden();

  // An emptied word is taken away after one question; after it the word can be set again.
  const asked = page.getByRole("alertdialog", { name: new RegExp(`^Remove “.?${mine.ar}.?”\\?$`) });
  await period.getByRole("link").click();
  await arabic.fill("");
  await save.click();
  await asked.getByRole("button", { name: "Cancel" }).click();
  await expect(arabic).toHaveValue("");
  await save.click();
  await asked.getByRole("button", { name: "Remove" }).click();
  await expect(drawer).toBeHidden();
  await expect(period).not.toContainText(mine.ar);
  await period.getByRole("button", { name: /^Add: Arabic/ }).click();
  await arabic.fill(mine.ar);
  await save.click();
  await expect(period).toContainText(mine.ar);

  // Import: the lines that are not five letters are shown back, the others join the list.
  const [first, second, third] = mine.list;
  const sheet = page.getByRole("dialog", { name: "Import words" });
  const lines = sheet.getByLabel("Words (5 letters, one per line)");
  await page.getByRole("button", { name: "Import words" }).click();
  await lines.fill(`${first}\n${second}\n${third}\nbad\nab1cd\n\n${first}`);
  await expect(sheet.getByText("Lines ready to send: 5")).toBeVisible();
  await sheet.getByRole("button", { name: "Add to list" }).click();
  const outcome = sheet.getByRole("region", { name: /^Added: 3\. Removed: 0\./ });
  await expect(outcome.getByText("bad", { exact: true })).toBeVisible();
  await expect(outcome.getByText("ab1cd", { exact: true })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();

  const list = part(page, /^Guess list/);
  await list.getByLabel("Starts with").fill(mine.prefix);
  await list.getByRole("button", { name: "Search" }).click();
  await expect(list.getByRole("heading", { name: "Guess list 1" })).toBeVisible();
  await expect(list.getByText(first, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Import words" }).click();
  await sheet.getByText("Remove from list", { exact: true }).first().click();
  await lines.fill(first);
  await sheet.getByRole("button", { name: "Remove from list" }).click();
  await page
    .getByRole("alertdialog", { name: "Remove these words from the list?" })
    .getByRole("button", { name: "Remove from list" })
    .click();
  await expect(sheet.getByText(/^Added: 0\. Removed: 1\./)).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(list.getByText("No matches")).toBeVisible();
});

const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toISOString().slice(0, 10);
const both = (en: string) => ({ ar: `سؤال ${en}`, en });

test("a challenge a colleague put together meanwhile is neither saved over nor taken away", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  type Period = {
    kind: string;
    startsOn: string;
    challenge: { questions: string[]; sponsor: { en: string } | null } | null;
  };
  const planned = async () =>
    (
      await heldBy<{ periods: Period[] }>(page, `/daily?from=${day(0)}&to=${day(28)}`)
    ).periods.filter(({ kind }) => kind === "challenge");
  const { startsOn = "" } =
    (await planned()).find((one) => one.startsOn > day(1) && (one.challenge ?? null) === null) ??
    {};
  const chosen = async () =>
    (await planned()).find((one) => one.startsOn === startsOn)?.challenge ?? null;

  const headers = { origin: WEB_ORIGIN };
  const tag = `${info.project.name}-${Date.now()}`;
  const ids: string[] = [];
  for (const place of [1, 2, 3]) {
    const made = await page.request.post("/v1/admin/daily/questions", {
      headers: { ...headers, "idempotency-key": crypto.randomUUID() },
      data: {
        prompt: both(`${tag} ${String(place)}`),
        options: [both("Riyadh"), both("Jeddah")],
        answer: 1,
      },
    });
    expect(made.ok(), await made.text()).toBe(true);
    ids.push(((await made.json()) as { question: { id: string } }).question.id);
  }
  const theirs = (sponsor: string) =>
    colleague(page, "PUT", `/daily/challenges/${startsOn}`, {
      questionIds: ids.toReversed(),
      sponsor: { name: { ar: "", en: sponsor } },
    });

  await page.goto(`/en/console/content?edit=${startsOn}`);
  const drawer = page.getByRole("dialog", { name: /^Challenge for / });
  for (const place of [1, 2, 3]) {
    await drawer
      .getByLabel(`Question ${String(place)}`, { exact: true })
      .selectOption({ label: `${tag} ${String(place)}` });
  }
  await theirs("Their sponsor");
  await drawer.getByRole("button", { name: "Save challenge" }).click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  const sponsor = drawer.getByLabel("Sponsor name in English (optional)");
  await expect(sponsor).toHaveValue("Their sponsor");
  expect((await chosen())?.questions).toEqual(ids.toReversed());
  await drawer.getByRole("button", { name: "Save challenge" }).click();
  await expect(drawer).toBeHidden();
  expect(await chosen()).toMatchObject({ questions: ids, sponsor: { en: "Their sponsor" } });

  // "Remove" was asked about what stands in the list, not about what a colleague put there since.
  await theirs("Their last sponsor");
  const row = part(page, "Schedule").getByRole("listitem").filter({ hasText: tag });
  const remove = async () => {
    const period = (await row.getByRole("link").innerText()).replaceAll(/\s+/g, " ");
    await (await openMore(page, period)).getByRole("menuitem", { name: "Remove" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  };
  await remove();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(row).toContainText("Their last sponsor");
  await remove();
  await expect(row).toHaveCount(0);
  expect(await chosen()).toBeNull();
});

test("an organizer who is not a Questify admin does not find the page", async ({ page }, info) => {
  await openBuilder(page, info.project.name);
  const response = await page.goto("/ar/console/content");
  expect(response?.status()).toBe(404);
});
