import { expect, test, type Locator, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's catalog (T-709b to T-709d, FR-1403, FR-1746), desktop and phone, English and Arabic: achievements, levels,
 * items, event templates and amounts, each a list that opens to a drawer. The database is shared by the runs, so each
 * project edits its own rows and every test leaves them as shipped (it takes back what it saved, which also proves the way
 * back). Nothing new is made: a template or an item can never be deleted again.
 */
const OWN = {
  desktop: {
    template: "Conference",
    achievement: { en: "Quest Hunter", ar: "صائد المهام" },
    item: { ar: "سيد المغامرة", en: "Adventure master", level: "المستوى 29" },
  },
  phone: {
    template: "Festival",
    achievement: { en: "City Roamer", ar: "جوّاب المدن" },
    item: { ar: "إطار الأسطورة", en: "Legend frame", level: "المستوى 28" },
  },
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

const rowOf = (page: Page, name: string): Locator =>
  page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name, exact: true }) });

const drawerOf = (page: Page): Locator => page.getByRole("dialog");
const questionOf = (page: Page): Locator => page.getByRole("alertdialog");

/** Opens a row's drawer and waits for its fields. */
async function open(page: Page, name: string): Promise<Locator> {
  await rowOf(page, name).getByRole("link").click();
  await expect(drawerOf(page).getByRole("heading", { name, level: 2 })).toBeVisible();
  return drawerOf(page);
}

/** "Undo the last change" in the menu of a row or a part. */
async function goBack(page: Page, about: string): Promise<void> {
  const menu = await openMore(page, about);
  await menu
    .getByRole("menuitem", { name: /^(Undo the last change|التراجع عن آخر تغيير)$/ })
    .click();
}

test("in English a template shows its card, says what is wrong with it, is saved and taken back", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const own = ownOf(info.project.name).template;
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/catalog");
  await expect(page.getByRole("heading", { name: "Catalog", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Event templates" }).click();
  await expect(page).toHaveURL(/tab=templates/);
  await expect(rowOf(page, own)).toContainText(/Quests: \d+\s*Rewards: \d+/);
  await expect(rowOf(page, own).getByRole("switch")).toBeChecked();
  await expectNoSidewaysScroll(page);

  // The keyboard opens it, Escape closes it, and the focus is where it was.
  const link = rowOf(page, own).getByRole("link");
  await link.press("Enter");
  const drawer = drawerOf(page);
  const card = drawer.getByRole("group", { name: "Offered to organizers" });
  await expect(card).toContainText(own);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(link).toBeFocused();

  await open(page, own);
  await drawer.getByText("Setup (JSON)").click();
  const setup = drawer.getByRole("textbox", { name: "Setup (JSON)" });
  const stored = await setup.inputValue();
  await setup.fill("{ not json");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer.getByText("This setup can't be saved:")).toBeVisible();
  await expect(setup).toBeFocused();
  await setup.fill(stored);
  await drawer.getByLabel("Name in English").fill(`${own} Plus`);
  await expect(card).toContainText(`${own} Plus`);
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(rowOf(page, `${own} Plus`)).toBeVisible();

  await goBack(page, `${own} Plus`);
  await expect(page.getByText("Went back to the earlier version.")).toBeVisible();
  await expect(rowOf(page, own)).toBeVisible();
  await expectNoSidewaysScroll(page);

  // A new one asks for its names, and a mistaken press loses nothing that was typed.
  await page.getByRole("button", { name: "New template" }).click();
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer.getByText("Write it in English, up to 120 characters.")).toBeVisible();
  await expect(drawer.getByLabel("Name in English")).toBeFocused();
  await drawer.getByLabel("Name in English").fill("National Day");
  await page.keyboard.press("Escape");
  await questionOf(page).getByRole("button", { name: "Discard" }).click();
  await expect(drawer).toHaveCount(0);
});

test("in Arabic an achievement's name and numbers are edited, and what pays players asks first", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const own = ownOf(info.project.name).achievement.ar;
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/catalog");
  await expect(page.getByRole("heading", { name: "الكتالوج", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const shown = await rowOf(page, own).innerText();

  const drawer = await open(page, own);
  const gold = drawer.getByLabel("ذهبية", { exact: true });
  const storedGold = Number(await gold.inputValue());
  const bronze = drawer.getByLabel("برونزية", { exact: true });
  const storedBronze = await bronze.inputValue();
  const name = drawer.getByLabel("الاسم بالعربية");
  const save = drawer.getByRole("button", { name: "حفظ", exact: true });
  await bronze.fill(String(storedGold));
  await name.fill("");
  await save.click();
  await expect(
    drawer.getByText("اكتب أعدادًا صحيحة تتصاعد من البرونزية إلى الذهبية."),
  ).toBeVisible();
  await expect(drawer.getByText("اكتب النص بالعربية. أقصى عدد للأحرف: 60.")).toBeVisible();
  await expect(name).toBeFocused();
  await bronze.fill(storedBronze);
  await name.fill(`${own} جدًا`);
  await gold.fill(String(storedGold + 1));
  await save.click();
  await expect(drawer).toHaveCount(0);
  const changed = rowOf(page, `${own} جدًا`);
  await expect(changed).toContainText(String(storedGold + 1));

  // Going back lowers gold again, so it asks once and names the XP and the item before it pays.
  await goBack(page, `${own} جدًا`);
  const question = questionOf(page);
  await expect(question).toContainText(`منح خبرة مقابل ${own} جدًا؟`);
  await expect(question).toContainText("ويحصلون معها على جائزة هذا الإنجاز.");
  await expect(question).toContainText("التراجع عن هذا التغيير لا يستردها.");
  await question.getByRole("button", { name: "إلغاء" }).click();
  await expect(changed).toBeVisible();
  await goBack(page, `${own} جدًا`);
  await question.getByRole("button", { name: "خفض ومنح الخبرة" }).click();
  await expect(page.getByText("عدنا إلى ما قبل التغيير.")).toBeVisible();
  await expect.poll(() => rowOf(page, own).innerText()).toBe(shown);
  await expectNoSidewaysScroll(page);
});

/** The words of the achievement "Unlocks" flow in each language of the console (T-404d). */
const UNLOCKS = {
  en: { unlocks: "Unlocks", tier: "At tier", save: "Save", none: "No item" },
  ar: { unlocks: "العنصر الذي يفتحه", tier: "عند الدرجة", save: "حفظ", none: "بلا عنصر" },
} as const;

for (const language of ["en", "ar"] as const) {
  test(`in ${language === "en" ? "English" : "Arabic"} the item an achievement unlocks is changed, removed, and put back`, async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    const words = UNLOCKS[language];
    const own = ownOf(info.project.name).achievement[language];
    await asAdmin(page, info.project.name);
    await page.goto(`/${language}/console/catalog`);
    await expect(page.locator("html")).toHaveAttribute("dir", language === "ar" ? "rtl" : "ltr");
    const row = rowOf(page, own);
    const stored = await row.innerText();

    const drawer = await open(page, own);
    const item = drawer.getByLabel(words.unlocks, { exact: true });
    const tier = drawer.getByLabel(words.tier, { exact: true });
    const kept = await item.inputValue();
    const options = await item
      .locator("option")
      .evaluateAll((all) => all.map((option) => (option as HTMLOptionElement).value));
    // A level's item, or another achievement's, is never offered: only the free ones and the one held.
    expect(options).not.toContain("level-2");
    expect(options).not.toContain("shop-compass-ring");
    const other = options.find((value) => value !== "" && value !== kept);
    expect(other, "an unassigned item to move to").toBeDefined();
    await item.selectOption(other ?? "");
    const chosen = (await item.locator("option:checked").innerText()).split(" · ")[0] ?? "";
    await tier.selectOption("silver");
    await drawer.getByRole("button", { name: words.save, exact: true }).click();
    await expect(drawer).toHaveCount(0);
    await expect(row).toContainText(chosen);
    // The way back puts back the item and the medal it came with before the change.
    await goBack(page, own);
    await expect.poll(() => row.innerText()).toBe(stored);

    await open(page, own);
    await expect(tier).toHaveValue("gold");
    await item.selectOption("");
    await expect(item.locator("option:checked")).toHaveText(words.none);
    await expect(tier).toHaveCount(0);
    await drawer.getByRole("button", { name: words.save, exact: true }).click();
    await expect(drawer).toHaveCount(0);
    await expect.poll(() => row.innerText()).not.toBe(stored);
    await goBack(page, own);
    await expect.poll(() => row.innerText()).toBe(stored);
    await expectNoSidewaysScroll(page);
  });
}

test("a save of the amounts names each changed one once, and the way back asks too", async ({
  page,
}, info) => {
  // One document for the whole platform: only the desktop run edits it, so two runs never cross.
  test.skip(info.project.name === "phone", "the amounts are one shared document");
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/catalog?tab=amounts");
  const gold = page.getByLabel("Gold tier (XP)");
  const stored = Number(await gold.inputValue());
  const question = questionOf(page);
  const save = page.getByRole("button", { name: "Save", exact: true });
  await expect(save).toHaveCount(0);
  await gold.fill("1001");
  await save.click();
  await expect(page.getByText(/^Write a whole number from \d+ to 1,000\.$/)).toBeVisible();
  await expect(gold).toBeFocused();

  // Another tab would lose what is typed, so it asks.
  await gold.fill(String(stored + 1));
  await page.getByRole("button", { name: "Items", exact: true }).click();
  await expect(question).toContainText("Discard unsaved changes?");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(gold).toHaveValue(String(stored + 1));

  await save.click();
  await expect(question).toContainText("Save the new amounts?");
  await expect(question).toContainText(`From now on: Gold tier ${stored} → ${stored + 1} XP.`);
  await question.getByRole("button", { name: "Save amounts" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(save).toHaveCount(0);
  await expect(gold).toHaveValue(String(stored + 1));

  await goBack(page, "XP");
  await expect(question).toContainText("Go back to the earlier amounts?");
  await expect(question).toContainText(`Gold tier ${stored + 1} → ${stored} XP.`);
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(gold).toHaveValue(String(stored + 1));
  await goBack(page, "XP");
  await question.getByRole("button", { name: "Go back", exact: true }).click();
  await expect(page.getByText("Went back to the earlier version.")).toBeVisible();
  await expect(gold).toHaveValue(String(stored));
  await expectNoSidewaysScroll(page);
});

test("the levels stand under their titles, and an edit waits in the page until it is saved or dropped", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/catalog");
  await page.getByRole("button", { name: "Levels and XP" }).click();
  await expect(page.getByRole("button", { name: /^Level \d+ / })).toHaveCount(29);
  await expect(page.getByRole("region", { name: "Pathfinder" })).toContainText("Levels 6 to 10");
  await expect(page.getByRole("group", { name: "XP table" })).toBeVisible();
  await expectNoSidewaysScroll(page);

  const drawer = drawerOf(page);
  await page.getByRole("button", { name: "Add a title" }).click();
  await drawer.getByLabel("From level").fill("6");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer.getByText("Write it in English, up to 40 characters.")).toBeVisible();
  await expect(drawer.getByLabel("Name in English")).toBeFocused();
  await drawer.getByLabel("Name in English").fill("Ranger");
  await drawer.getByLabel("Name in Arabic").fill("جوّال");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer.getByText("no level may repeat", { exact: false })).toBeVisible();
  await drawer.getByLabel("From level").fill("9");
  await page.keyboard.press("Escape");

  // Nothing is asked and nothing is lost: the page shows it, and the bar at the bottom holds it.
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Pathfinder" })).toContainText("Levels 6 to 8");
  await expect(page.getByRole("region", { name: "Ranger" })).toContainText("Levels 9 to 10");
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("region", { name: "Ranger" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Pathfinder" })).toContainText("Levels 6 to 10");
  await expectNoSidewaysScroll(page);
});

test("a level is moved after the question what that does to players; a way back that pays names the level", async ({
  page,
}, info) => {
  // One document for the whole platform: only the desktop run edits it, so two runs never cross.
  test.skip(info.project.name === "phone", "the XP table is one shared document");
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/catalog?tab=levels");
  const top = page.getByRole("button", { name: /^Level 30 / });
  await top.click();
  const drawer = drawerOf(page);
  const start = drawer.getByLabel("Starts at (XP)");
  const stored = Number(await start.inputValue());
  const question = questionOf(page);
  await start.fill("10");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    drawer.getByText(/^Write a number above [\d,]+, where level 29 starts\.$/),
  ).toBeVisible();
  await expect(start).toBeFocused();
  await start.fill(String(stored + 1));
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(question).toContainText("Save the XP table?");
  await question.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(top).toContainText((stored + 1).toLocaleString("en"));

  // The way back names the levels it lowers (the API's refusal), not only that it cannot be undone.
  await goBack(page, "XP table");
  await expect(question).toContainText("levels 30 start");
  await question.getByRole("button", { name: "Go back", exact: true }).click();
  await expect(page.getByText("Went back to the earlier version.")).toBeVisible();
  await expect(top).toContainText(stored.toLocaleString("en"));
  await expectNoSidewaysScroll(page);
});

test("in Arabic an item is found, renamed and taken back; one that an achievement gives names it", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const own = ownOf(info.project.name).item;
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/catalog");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: "العناصر", exact: true }).click();
  const search = page.getByRole("searchbox", { name: "بحث" });
  await search.fill("حلقة البوصلة");
  await expect(rowOf(page, "حلقة البوصلة")).toContainText("رحّالة");
  await search.fill(own.en);
  await expect(rowOf(page, own.ar)).toContainText(own.level);
  await expectNoSidewaysScroll(page);

  const drawer = await open(page, own.ar);
  const english = drawer.getByLabel("الاسم بالإنجليزية");
  await english.fill(`${own.en} II`);
  await expect(drawer.getByRole("group", { name: "في التطبيق" })).toContainText(`${own.en} II`);
  await drawer.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText("حُفظت", { exact: true })).toBeVisible();
  await goBack(page, own.ar);
  await expect(page.getByText("عدنا إلى ما قبل التغيير.")).toBeVisible();
  await open(page, own.ar);
  await expect(english).toHaveValue(own.en);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);

  // A new one starts with its kind; each kind brings its own pictures, a title none.
  await page.getByRole("button", { name: "عنصر جديد" }).click();
  await expect(drawer.getByRole("radio", { name: /^الإطار \d+$/ })).toHaveCount(20);
  await drawer.getByRole("radio", { name: "شخصية" }).check();
  await expect(drawer.getByRole("radio", { name: "المها" })).toBeVisible();
  await drawer.getByRole("radio", { name: "لقب" }).check();
  await expect(drawer.getByRole("group", { name: "الشكل" })).toHaveCount(0);
  await expectNoSidewaysScroll(page);
});

test("an organizer who is not a Questify admin does not find the catalog", async ({
  page,
}, info) => {
  await openBuilder(page, info.project.name);
  const response = await page.goto("/ar/console/catalog");
  expect(response?.status()).toBe(404);
});
