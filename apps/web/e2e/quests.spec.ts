import { expect, test, type Locator, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { eventOf, makeCategory, makeQuest } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";
import {
  MORE_OPTIONS,
  addCategory,
  addQuest,
  categoryRow,
  newCategory,
  newQuest,
  openFold,
  openForm,
  pressAdd,
  questRow,
  save,
} from "#e2e/quest-form.ts";

/**
 * The Quests page (OD-30, OD-31), in Arabic: quests and categories built in their drawers on one trail, their order, what
 * is hidden and what is pinned, the questions before something goes away or changes for players, and a category's rules.
 */

/** Quests this check only needs, there when the page opens again. */
async function withQuests(page: Page, ...titles: readonly string[]): Promise<void> {
  for (const ar of titles) {
    // oxlint-disable-next-line no-await-in-loop -- they stand on the trail in the order they are made.
    await makeQuest(page, eventOf(page), { ar });
  }
  await page.reload();
  await expect(questRow(page, titles.at(-1) ?? "")).toBeVisible();
}

/** Presses a line of the menu of a quest or a category. */
async function chooseFor(page: Page, name: string, line: string): Promise<void> {
  await (await openMore(page, name)).getByRole("menuitem", { name: line, exact: true }).click();
}

test("builds quests and categories in Arabic, reorders, hides, and deletes a category by moving its quests", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  // A new event shows the way to its first quest, and under it the category it begins with: its name can be changed at once.
  await expect(page.getByText("لا مهام بعد")).toBeVisible();
  const first = await openForm(page, "عام");
  await first.getByRole("textbox", { name: "الاسم بالعربية" }).fill("البداية");
  await save(first);
  await expect(categoryRow(page, "البداية")).toBeVisible();

  await addQuest(await newQuest(page, "scan_qr", "ابحث عن المسرح"));
  await addQuest(await newQuest(page, "scan_qr", "التقِ بالمتحدث"));
  await addCategory(await newCategory(page, "القاعة الكبرى"));
  const trail = page.getByRole("main").getByRole("listitem");
  await expect(trail.nth(0)).toContainText("البداية");
  await expect(trail.nth(1)).toContainText("ابحث عن المسرح");
  await expect(trail.nth(3)).toContainText("القاعة الكبرى");

  // The list of the categories says how many quests each has, and leads to it.
  await page
    .getByRole("main")
    .getByRole("button", { name: /^الفئات/ })
    .click();
  const categories = page.getByRole("menu", { name: "الفئات" });
  await expect(categories.getByRole("menuitem", { name: /البداية/ })).toHaveText(/2$/);
  await categories.getByRole("menuitem", { name: /القاعة الكبرى/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "القاعة الكبرى" })).toBeFocused();

  await chooseFor(page, "التقِ بالمتحدث", "نقل لأعلى");
  await expect(trail.nth(1)).toContainText("التقِ بالمتحدث");
  await expect(trail.nth(2)).toContainText("ابحث عن المسرح");

  await chooseFor(page, "التقِ بالمتحدث", "إخفاء");
  const moved = questRow(page, "التقِ بالمتحدث");
  await expect(moved.getByText("الظهور متوقف", { exact: true })).toBeVisible();

  await chooseFor(page, "البداية", "حذف فئة");
  const asks = page.getByRole("alertdialog", { name: "حذف فئة؟" });
  await expect(asks.getByText("مهام في «البداية»: 2. ماذا تريد أن يحدث عند الحذف؟")).toBeVisible();
  // Nothing is chosen for the person: the button waits for a choice.
  const remove = asks.getByRole("button", { name: "حذف فئة" });
  await expect(remove).toBeDisabled();
  await asks.getByRole("radio", { name: "نقلها إلى" }).check();
  const other = asks.getByRole("combobox", { name: "نقلها إلى" });
  await expect(other.locator("option:checked")).toHaveText("القاعة الكبرى");
  await remove.click();
  await expect(page.getByRole("heading", { name: "المهام", level: 1 })).toBeFocused();
  await expect(categoryRow(page, "البداية")).toHaveCount(0);
  await expect(trail.nth(0)).toContainText("القاعة الكبرى");
  await expect(trail.nth(1)).toContainText("التقِ بالمتحدث");
  await expect(trail.nth(2)).toContainText("ابحث عن المسرح");
});

test("an entry-code quest refuses a short code before sending anything, and its copy asks for a code of its own", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  let sent = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/quests")) {
      sent += 1;
    }
  });
  const form = await newQuest(page, "enter_code", "الرمز السري");
  const code = form.getByRole("textbox", { name: "الرمز", exact: true });
  await code.fill("ab");
  await pressAdd(form);
  await expect(form.getByText("من 4 إلى 32 حرفًا إنجليزيًا أو رقمًا.")).toBeVisible();
  await expect(code).toBeFocused();
  expect(sent).toBe(0);
  await code.fill("najd2030");
  await addQuest(form);
  await expect(questRow(page, "الرمز السري")).toBeVisible();
  expect(sent).toBe(1);

  await chooseFor(page, "الرمز السري", "إنشاء نسخة");
  await expect(form.getByRole("textbox", { name: "العنوان بالعربية" })).toHaveValue("الرمز السري");
  await expect(code).toHaveValue("");
  await pressAdd(form);
  await expect(code).toBeFocused();
  expect(sent).toBe(1);
});

test("a question opened far down the page comes into view, on Cancel, and gives the focus back", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  for (const ar of ["الأولى", "الثانية", "الثالثة", "الرابعة"]) {
    // oxlint-disable-next-line no-await-in-loop -- they stand on the trail in the order they are made.
    await makeCategory(page, eventOf(page), { ar });
  }
  await page.reload();
  await chooseFor(page, "الرابعة", "حذف فئة");
  const asks = page.getByRole("alertdialog", { name: "حذف فئة؟" });
  await expect(asks.getByRole("heading")).toBeInViewport();
  // What cannot be taken back starts on Cancel, so a hurried Enter changes nothing.
  const cancel = asks.getByRole("button", { name: "إلغاء" });
  await expect(cancel).toBeFocused();
  await cancel.press("Enter");
  await expect(asks).toHaveCount(0);
  await expect(page.getByRole("button", { name: "إجراءات أخرى: الرابعة" })).toBeFocused();
});

const titleIn = (form: Locator) => form.getByRole("textbox", { name: "العنوان بالعربية" });

test("a quest that is deleted from its own drawer asks nothing about what was typed there, and the next form still does", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const [GONE, OTHER] = ["المسرح الكبير", "زر جناح الرعاة"];
  await withQuests(page, GONE, OTHER);
  const asks = page.getByRole("alertdialog");
  const gone = await openForm(page, GONE);
  await titleIn(gone).fill("لم يُحفظ");
  await gone.getByRole("button", { name: /^إجراءات أخرى/ }).click();
  await page.getByRole("menuitem", { name: "حذف مهمة", exact: true }).click();
  await asks.getByRole("button", { name: "حذف مهمة", exact: true }).click();
  await expect(page.getByText("حُذفت", { exact: true })).toBeVisible();
  await expect(gone).toHaveCount(0);
  await expect(asks).toHaveCount(0);
  await expect(questRow(page, GONE)).toHaveCount(0);

  const other = await openForm(page, OTHER);
  await titleIn(other).fill("لم يُحفظ");
  await page.goBack();
  await expect(asks.getByRole("heading", { name: "تجاهل التغييرات غير المحفوظة؟" })).toBeVisible();
  await asks.getByRole("button", { name: "إلغاء" }).click();
  await expect(titleIn(other)).toHaveValue("لم يُحفظ");
});

test("in a live event, a change waits for the confirmation and then goes through", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const moved = await request.post(`http://127.0.0.1:${CONTROL_PORT}/event-status`, {
    data: { eventId: eventOf(page).eventId, status: "live" },
  });
  expect(moved.status()).toBe(204);
  await withQuests(page, "ابحث عن المسرح");

  await chooseFor(page, "ابحث عن المسرح", "إخفاء");
  const asks = page.getByRole("alertdialog");
  await expect(asks.getByRole("heading", { name: "الفعالية جارية" })).toBeFocused();
  const hidden = questRow(page, "ابحث عن المسرح").getByText("الظهور متوقف", { exact: true });
  await expect(hidden).toHaveCount(0);
  await asks.getByRole("button", { name: "حفظ ونشر" }).click();
  await expect(hidden).toBeVisible();
});

test("pins one quest as Up next, moves the pin, keeps it while the quest is hidden, and clears it", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await withQuests(page, "زر جناح الرعاة", "التقط صورة");
  const pinOn = (title: string) =>
    questRow(page, title).getByText("مثبّت في «التالي»", { exact: true });

  await chooseFor(page, "زر جناح الرعاة", "تثبيت في «التالي»");
  await expect(pinOn("زر جناح الرعاة")).toBeVisible();
  await expect(pinOn("التقط صورة")).toHaveCount(0);

  // One pin per event: pinning another moves it.
  await chooseFor(page, "التقط صورة", "تثبيت في «التالي»");
  await expect(pinOn("التقط صورة")).toBeVisible();
  await expect(pinOn("زر جناح الرعاة")).toHaveCount(0);

  // Both stand on the row, so nobody wonders why players do not see it.
  await chooseFor(page, "التقط صورة", "إخفاء");
  const second = questRow(page, "التقط صورة");
  await expect(second.getByText("الظهور متوقف", { exact: true })).toBeVisible();
  await expect(pinOn("التقط صورة")).toBeVisible();

  await chooseFor(page, "التقط صورة", "إزالة التثبيت");
  await expect(pinOn("التقط صورة")).toHaveCount(0);
});

test("sets a category's order, opening time, unlock and bonus, and shows them on the trail (T-304)", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await withQuests(page, "ابحث عن المسرح");
  const form = await newCategory(page, "الفصل الثاني");
  await openFold(form, MORE_OPTIONS);
  await form.getByRole("radio", { name: "بالترتيب" }).check();
  await form.getByLabel("موعد الفتح", { exact: true }).fill("2030-11-01T16:00");
  await form.getByRole("combobox", { name: "الفتح بعد إكمال" }).selectOption({ label: "عام" });
  await form.getByRole("textbox", { name: "مكافأة الإكمال" }).fill("250");
  await addCategory(form);
  const second = categoryRow(page, "الفصل الثاني");
  await expect(second.getByText("بالترتيب", { exact: true })).toBeVisible();
  await expect(second.getByText(/^موعد الفتح: .*16:00/)).toBeVisible();
  await expect(second.getByText("بعد «عام»", { exact: true })).toBeVisible();
  await expect(second.getByText(/^مكافأة .*250/)).toBeVisible();

  // What another category waits for stays, and the page says why.
  await chooseFor(page, "عام", "حذف فئة");
  const asks = page.getByRole("alertdialog", { name: "حذف فئة؟" });
  await asks.getByRole("radio", { name: "نقلها إلى" }).check();
  await asks.getByRole("button", { name: "حذف فئة" }).click();
  await expect(page.getByText("يُفتح محتوى آخر بعد إكمال هذا", { exact: false })).toBeVisible();
  await expect(categoryRow(page, "عام")).toBeVisible();
});

test("sets a category's refresh, hides it, and leads to its secret code (T-304c)", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await withQuests(page, "ابحث عن المسرح");
  const form = await newCategory(page, "كنز يومي");
  await openFold(form, MORE_OPTIONS);
  await form.getByRole("combobox", { name: "التجديد" }).selectOption("daily");
  await form.getByRole("checkbox", { name: "الإخفاء حتى الاكتشاف" }).check();
  await addCategory(form);
  const daily = categoryRow(page, "كنز يومي");
  await expect(daily.getByText("تجدد يومي", { exact: true })).toBeVisible();
  await expect(daily.getByText("إخفاء حتى الاكتشاف", { exact: true })).toBeVisible();

  await chooseFor(page, "كنز يومي", "الرمز السري");
  const code = page.getByRole("img", { name: "رمز QR السري، فئة: «كنز يومي»" });
  await expect(code).toBeInViewport();
  await expect(page.getByRole("main").getByText(/^الرمز السري/)).toBeVisible();
});
