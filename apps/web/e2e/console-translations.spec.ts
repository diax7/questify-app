import { expect, test, type Locator, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CHANGED_MEANWHILE, colleague } from "#e2e/colleague.ts";
import { openFromMenu, pickFilter } from "#e2e/nav.ts";
import { CONTROL_PORT, WEB_ORIGIN } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's App texts (T-702, FR-1765, FR-1766, FR-1757), desktop and phone, English and Arabic: every text by where
 * it shows and under the screen it is on, found by its key or its words, and changed in its row; before Save its foot says
 * where, in which language and when people read the change. What a colleague wrote meanwhile is not saved over. The
 * database is shared by the runs, so each project edits its own key and every test leaves it as shipped. The key's shipped
 * texts are the ones in `MESSAGES`; the app downloads a change as `GET /v1/translations`.
 */
const OWN = {
  desktop: { key: "common.retry", en: "Try again", ar: "إعادة المحاولة" },
  phone: { key: "common.continue", en: "Continue", ar: "متابعة" },
} as const;

const ownOf = (project: string) => (project === "phone" ? OWN.phone : OWN.desktop);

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

const rowOf = (page: Page, key: string): Locator => page.locator(`[id="text-${key}"]`);

/** One language of a text in its row, while the row is closed. */
const cellOf = (page: Page, key: string, language: "ar" | "en"): Locator =>
  rowOf(page, key).locator(`div[lang="${language}"]`);

const finderOf = (page: Page): Locator => page.getByRole("main").getByRole("searchbox");

const placeOf = (page: Page, name: RegExp): Locator =>
  page
    .getByRole("navigation", { name: /^(Where it shows|مكان الظهور)$/ })
    .getByRole("button", { name });

/** What the app would download right now for a key. */
async function downloaded(page: Page, language: "ar" | "en", key: string): Promise<unknown> {
  const response = await page.request.get("/v1/translations");
  const bundle = (await response.json()) as Record<string, Record<string, string>>;
  return bundle[language]?.[key];
}

/** Puts the key back to the shipped text through the API, whatever state a failed test left it in. */
test.afterEach(async ({ page }, info) => {
  const { key } = ownOf(info.project.name);
  await page.request.put(`/v1/admin/translations/${key}`, {
    data: { ar: "", en: "" },
    headers: { origin: WEB_ORIGIN },
  });
});

test("in English an admin finds a text by its words, changes it in its row and goes back to the original", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  const { key, en, ar } = ownOf(info.project.name);
  await page.goto("/en/console/translations");
  await expect(page.getByRole("heading", { name: "App texts", level: 1 })).toBeVisible();
  await finderOf(page).fill(en);
  const row = rowOf(page, key);
  const edit = row.getByRole("button", { name: `Edit ${key}` });
  await expect(cellOf(page, key, "en")).toHaveText(en);
  await expect(cellOf(page, key, "ar")).toHaveText(ar);

  // The keyboard opens it into its first box, Escape closes it, and the focus is on the row again.
  await edit.press("Enter");
  const box = row.getByRole("textbox", { name: "English" });
  await expect(box).toBeFocused();
  await expect(box).toHaveValue(en);
  await page.keyboard.press("Escape");
  await expect(edit).toBeFocused();

  await edit.click();
  const original = row.getByRole("button", { name: "Use the original" });
  const save = row.getByRole("button", { name: "Save", exact: true });
  await expect(row.getByText(key, { exact: true })).toBeVisible();
  await expect(original).toHaveCount(0);
  await expect(save).toHaveAccessibleDescription("");
  await box.fill("Retry now");
  await expect(save).toHaveAccessibleDescription("App · English · On phones within a minute");
  await save.click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(cellOf(page, key, "en")).toContainText("Retry now");
  await expect(cellOf(page, key, "en")).toContainText(`Original ${en}`);
  await expect(cellOf(page, key, "ar")).toHaveText(ar);
  await expect(row.getByText("Changed", { exact: true })).toBeVisible();
  await expect(edit).toBeFocused();
  expect(await downloaded(page, "en", key)).toBe("Retry now");
  expect(await downloaded(page, "ar", key)).toBeUndefined();

  // It is found by what it says now, and it leaves the list of changed texts when it goes back.
  await finderOf(page).fill("retry now");
  await pickFilter(page, "Changed");
  await expect(row).toBeVisible();
  await edit.click();
  await original.click();
  await expect(box).toHaveValue(en);
  await save.click();
  await expect(row).toHaveCount(0);
  expect(await downloaded(page, "en", key)).toBeUndefined();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(finderOf(page)).toHaveValue("");
  await expectNoSidewaysScroll(page);
});

test("a text is not saved over a colleague's, and Undo leaves the row alone that is open again", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  const { key } = ownOf(info.project.name);
  await page.goto("/en/console/translations");
  await finderOf(page).fill(key);
  const row = rowOf(page, key);
  const edit = row.getByRole("button", { name: `Edit ${key}` });
  await edit.click();
  const box = row.getByRole("textbox", { name: "English" });
  const save = row.getByRole("button", { name: "Save", exact: true });
  await box.fill("My words");
  await colleague(page, "PUT", `/translations/${key}`, { en: "Their words" });
  await save.click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(box).toHaveValue("My words");
  expect(await downloaded(page, "en", key)).toBe("Their words");
  await save.click();
  await expect(edit).toBeFocused();
  expect(await downloaded(page, "en", key)).toBe("My words");

  // Undo puts back what stood there before this save, which is theirs, and closes nothing that is typed in again.
  await edit.click();
  await box.fill("Newer words");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(() => downloaded(page, "en", key)).toBe("Their words");
  await expect(box).toHaveValue("Newer words");
});

test("a place that is filled in later goes whole or stays, and Save waits until it is back", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/translations");
  const key = "quests.pointsShort";
  await finderOf(page).fill(key);
  const row = rowOf(page, key);
  await row.getByRole("button", { name: `Edit ${key}` }).click();
  const box = row.getByRole("textbox", { name: "English" });
  await expect(box).toHaveValue("{currency}: {points}");

  // Typed in the middle of it, a letter lands behind it.
  await box.press("End");
  await box.press("ArrowLeft");
  await box.press("ArrowLeft");
  await box.pressSequentially("!");
  await expect(box).toHaveValue("{currency}: {points}!");
  await box.press("Backspace");
  await box.press("Backspace");
  await expect(box).toHaveValue("{currency}: ");

  // It is said at once, not only after a press; the press leads back to the box.
  const back = row.getByRole("button", { name: "Put back {points}" });
  await expect(back).toBeVisible();
  await expect(row.getByText("Put back what is missing.")).toBeVisible();
  await row.getByRole("button", { name: "Save", exact: true }).click();
  await expect(box).toBeFocused();
  await back.click();
  await expect(box).toHaveValue("{currency}: {points}");
  await expect(back).toHaveCount(0);

  // A keyboard that puts a word together, as a phone's does, is left alone until the word is done.
  await box.press("End");
  await box.press("ArrowLeft");
  const keyboard = await page.context().newCDPSession(page);
  for (const text of ["ن", "نق", "نقا"]) {
    const end = text.length;
    await keyboard.send("Input.imeSetComposition", {
      text,
      selectionStart: end,
      selectionEnd: end,
    });
  }
  await keyboard.send("Input.insertText", { text: "نقاط" });
  await expect(box).toHaveValue("{currency}: {points}نقاط");
  await box.fill("{currency}: {points}");

  // A brace of one's own is no place, so it is not taken.
  await box.pressSequentially(" {oops}");
  await expect(box).toHaveValue("{currency}: {points} oops");
  // Letters that come faster than the page is drawn stand where they were typed, also behind one that was not taken.
  await box.press("Home");
  await box.evaluate(() => {
    for (const letter of "{Now ") {
      document.execCommand("insertText", false, letter);
    }
  });
  await expect(box).toHaveValue("Now {currency}: {points} oops");
  await page.keyboard.press("Escape");
  await page
    .getByRole("alertdialog", { name: "Discard unsaved changes?" })
    .getByRole("button", { name: "Discard" })
    .click();
  await expect(cellOf(page, key, "en")).toHaveText("{currency}: {points}");
  await expectNoSidewaysScroll(page);
});

test("in Arabic the page reads right to left, each box as its own language does, and Undo takes a change back", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  const { key, ar, en } = ownOf(info.project.name);
  await page.goto("/ar/console/translations");
  await expect(page.getByRole("heading", { name: "نصوص التطبيق", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await finderOf(page).fill(ar);
  const row = rowOf(page, key);
  await expect(cellOf(page, key, "ar")).toHaveAttribute("dir", "rtl");
  await expect(cellOf(page, key, "en")).toHaveAttribute("dir", "ltr");
  await expect(cellOf(page, key, "ar")).toHaveText(ar);

  await row.getByRole("button", { name: `تعديل ${key}` }).click();
  const box = row.getByRole("textbox", { name: "العربية" });
  await expect(box).toBeFocused();
  await expect(box).toHaveAttribute("dir", "rtl");
  await expect(row.getByRole("textbox", { name: "الإنجليزية" })).toHaveAttribute("dir", "ltr");
  await box.fill("أعد المحاولة الآن");
  await row.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(cellOf(page, key, "ar")).toContainText("أعد المحاولة الآن");
  await expect(cellOf(page, key, "ar")).toContainText(`الأصل ${ar}`);
  await expect(cellOf(page, key, "en")).toHaveText(en);
  expect(await downloaded(page, "ar", key)).toBe("أعد المحاولة الآن");

  await page.getByRole("button", { name: "تراجع", exact: true }).click();
  await expect(cellOf(page, key, "ar")).toHaveText(ar);
  expect(await downloaded(page, "ar", key)).toBeUndefined();
  await expectNoSidewaysScroll(page);
});

test("what no player would read has a lock where others have a pencil", async ({ page }, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/translations");
  await finderOf(page).fill("signIn.consentBody");
  const legal = rowOf(page, "signIn.consentBody");
  await expect(legal.getByRole("img", { name: "Read-only" })).toBeVisible();
  await expect(cellOf(page, "signIn.consentBody", "en")).not.toBeEmpty();
  await expect(legal.getByRole("button")).toHaveCount(0);

  // Found in another place only: the page says where, and leads there.
  await finderOf(page).fill("studio.save.save");
  await expect(page.getByRole("main").getByText("No matches", { exact: true })).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("button", { name: /^Dashboard/ })
    .last()
    .click();
  await expect(page).toHaveURL(/tab=dashboard/);
  const button = rowOf(page, "studio.save.save");
  await expect(button.getByRole("img", { name: "Not shown in the app" })).toBeVisible();
  await expect(button.getByRole("button")).toHaveCount(0);

  // The app brings this one along and draws it nowhere: a change would do nothing, so it cannot be made.
  await finderOf(page).fill("common.unsavedBody");
  const unread = rowOf(page, "common.unsavedBody");
  await expect(unread.getByRole("img", { name: "Not shown in the app" })).toBeVisible();
  await expect(unread.getByRole("button")).toHaveCount(0);
  await expectNoSidewaysScroll(page);
});

test("what is typed stays while the list is narrowed, and a way out that would lose it asks", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  const { key, en } = ownOf(info.project.name);
  await page.goto("/en/console/translations");
  await finderOf(page).fill(key);
  const row = rowOf(page, key);
  await row.getByRole("button", { name: `Edit ${key}` }).click();
  const box = row.getByRole("textbox", { name: "English" });
  await box.fill("Unsaved wording");
  await finderOf(page).fill("nav.home");
  await expect(rowOf(page, "nav.home")).toBeVisible();
  await expect(box).toHaveValue("Unsaved wording");
  // Taken back to the original by hand, it is open all the same: somebody is still typing in it.
  await box.fill(en);
  await box.pressSequentially("!");
  await expect(box).toHaveValue(`${en}!`);
  await box.fill("Unsaved wording");

  const question = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
  await placeOf(page, /^Dashboard/).click();
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(box).toHaveValue("Unsaved wording");
  await rowOf(page, "nav.home").getByRole("button").click();
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(row).toHaveCount(0);
  await expect(rowOf(page, "nav.home").getByRole("textbox", { name: "English" })).toBeFocused();
  await page.keyboard.press("Escape");
  expect(await downloaded(page, "en", key)).toBeUndefined();

  // A link to another page of the console asks too, and Discard goes on to it.
  await finderOf(page).fill(key);
  await expect(cellOf(page, key, "en")).toHaveText(en);
  await row.getByRole("button", { name: `Edit ${key}` }).click();
  await box.fill("Unsaved again");
  await openFromMenu(page, "Usage");
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(page).toHaveURL(/\/console\/usage/);
});

test("a place shows its own texts, the next ones come while it scrolls, and the search stays in sight", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/translations");
  const rows = page.locator('[id^="text-"]');
  await expect(rows.first()).toBeVisible();
  const first = await rows.first().getAttribute("id");
  await placeOf(page, /^Operator mode/).click();
  await expect(page).toHaveURL(/tab=operator/);
  await expect(rows.first()).not.toHaveAttribute("id", first ?? "");
  const drawn = await rows.count();
  await rows.last().scrollIntoViewIfNeeded();
  await expect.poll(() => rows.count()).toBeGreaterThan(drawn);
  await expect(finderOf(page)).toBeInViewport();
  await expectNoSidewaysScroll(page);
});

test("the texts stand under the screen they are on, and the name of a screen leads to any other", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/translations");
  const screen = (name: string): Locator =>
    page.getByRole("heading", { name: new RegExp(`^${name} \\d+$`), level: 2 });
  const heads = page.getByRole("main").getByRole("heading", { level: 2 });
  await heads.first().getByRole("button").click();
  const menu = page.getByRole("menu", { name: "Screens" });
  await menu.getByRole("menuitemradio", { name: /^Rewards \d+$/ }).click();

  // The name comes to a stop under the search with the focus on it, and its own texts stand right under it.
  await expect(menu).toHaveCount(0);
  await expect(screen("Rewards").getByRole("button")).toBeFocused();
  await expect(screen("Rewards")).toBeInViewport();
  const list = page.getByRole("list", { name: /^Rewards \d+$/ });
  await expect(list.getByRole("listitem").first()).toBeInViewport();
  await expect(finderOf(page)).toBeInViewport();

  // A search keeps the screen of what it finds, and says how much of it is left there.
  await finderOf(page).fill("about.title");
  await expect(screen("About and privacy")).toHaveText(/ 1$/);
  await expect(screen("Rewards")).toHaveCount(0);
  await expect(rowOf(page, "about.title").getByText("about.title", { exact: true })).toBeVisible();
  await expectNoSidewaysScroll(page);
});
