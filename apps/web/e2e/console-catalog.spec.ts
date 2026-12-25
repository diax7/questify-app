import { expect, test, type Locator, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CHANGED_MEANWHILE, colleague, heldBy } from "#e2e/colleague.ts";
import { openMore } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's catalog (T-709b to T-709d, FR-1403, FR-1746), desktop and phone, English and Arabic: achievements, levels,
 * items, event templates and amounts, each a list that opens to a drawer, and one search over all of them. Over the button
 * of a form stands what becomes what and whom it reaches, and it is read with the button. A name in one of the two
 * languages is enough (ADR-898). What a colleague changed meanwhile is never saved over. The database is shared by the
 * runs, so each project edits its own rows and every test leaves them as shipped (it takes back what it saved, which also
 * proves the way back). Nothing new is made: a template or an item can never be deleted again.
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

/** The one search of the page, in its head. */
const searchOf = (page: Page): Locator =>
  page.getByRole("main").getByRole("searchbox", { name: /^(Search catalog|بحث في الكتالوج)$/ });

/** Puts back what a test and its colleague changed, whatever state it ended in. */
let putBack: (() => Promise<void>) | undefined;
test.afterEach(async () => {
  const restore = putBack;
  putBack = undefined;
  await restore?.();
});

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
  await expect(rowOf(page, own).getByRole("checkbox")).toBeChecked();
  await expectNoSidewaysScroll(page);

  // The keyboard opens it, Escape closes it, and the focus is where it was.
  const link = rowOf(page, own).getByRole("link");
  await link.press("Enter");
  const drawer = drawerOf(page);
  const card = drawer.getByRole("group", { name: "As organizers see it" });
  const save = drawer.getByRole("button", { name: "Save", exact: true });
  await expect(card).toContainText(own);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(link).toBeFocused();

  await open(page, own);
  await drawer.getByText("Setup (JSON)").click();
  const setup = drawer.getByRole("textbox", { name: "Setup (JSON)" });
  const stored = await setup.inputValue();
  await setup.fill("{ not json");
  await save.click();
  await expect(drawer.getByText("This setup can't be saved:")).toBeVisible();
  await expect(setup).toBeFocused();
  await setup.fill(stored);
  await drawer.getByLabel("Name in English").fill(`${own} Plus`);
  await expect(card).toContainText(`${own} Plus`);
  await expect(save).toHaveAccessibleDescription(
    new RegExp(`^${own} then ${own} Plus New events only$`),
  );
  await save.click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(rowOf(page, `${own} Plus`)).toBeVisible();

  await goBack(page, `${own} Plus`);
  await expect(page.getByText("Went back to the earlier version.")).toBeVisible();
  await expect(rowOf(page, own)).toBeVisible();
  await expectNoSidewaysScroll(page);

  // A new one asks for its texts, each once for its two languages, and a mistaken press loses nothing that was typed.
  await page.getByRole("button", { name: "New template" }).click();
  await save.click();
  await expect(drawer.getByText("Write it in Arabic or English.")).toHaveCount(2);
  await expect(drawer.getByLabel("Name in English")).toBeFocused();
  await drawer.getByLabel("Name in English").fill("National Day");
  await page.keyboard.press("Escape");
  await questionOf(page).getByRole("button", { name: "Discard" }).click();
  await expect(drawer).toHaveCount(0);

  // A setup of one's own is something typed too: another start does not replace it unasked.
  await page.getByRole("button", { name: "New template" }).click();
  await drawer.getByText("Setup (JSON)").click();
  await setup.fill('{"mine":true}');
  await drawer.getByLabel("Starts from").selectOption({ label: own });
  await questionOf(page).getByRole("button", { name: "Cancel" }).click();
  await expect(setup).toHaveValue('{"mine":true}');
  await drawer.getByLabel("Starts from").selectOption({ label: own });
  await questionOf(page).getByRole("button", { name: "Discard" }).click();
  await expect(setup).toHaveValue(stored);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
});

type Both = Readonly<Record<"ar" | "en", string>>;
type Template = Readonly<{
  key: string;
  name: Both;
  description: Both;
  body: unknown;
  enabled: boolean;
}>;

test("a template is not saved over a colleague's change: that is said, and what was typed stands over theirs", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const own = ownOf(info.project.name).template;
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/catalog?tab=templates");
  const offered = rowOf(page, own).getByRole("checkbox");
  await expect(offered).toBeChecked();
  const all = async () =>
    (await heldBy<{ templates: readonly Template[] }>(page, "/catalog/templates")).templates;
  const { key = "", ...shipped } = (await all()).find(({ name }) => name.en === own) ?? {};
  const now = async () => (await all()).find((template) => template.key === key);
  const path = `/catalog/templates/${key}`;
  const { name, description, body, enabled } = shipped as Omit<Template, "key">;
  const asShipped = { name, description, body, enabled };
  const theirs = (en: string) =>
    colleague(page, "PUT", path, { ...asShipped, description: { ...description, en } });
  putBack = () => colleague(page, "PUT", path, asShipped);
  // The switch in the row changes itself and nothing else, and so does its Undo.
  await theirs("Their first words");
  await offered.click();
  await expect
    .poll(now)
    .toMatchObject({ enabled: false, description: { en: "Their first words" } });
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(now).toMatchObject({ enabled: true, description: { en: "Their first words" } });
  await expect(offered).toBeChecked();

  const drawer = await open(page, own);
  await theirs("Their last words");
  const english = drawer.getByLabel("Name in English");
  const save = drawer.getByRole("button", { name: "Save", exact: true });
  await english.fill(`${own} Plus`);
  await save.click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(drawer.getByLabel("Description in English")).toHaveValue("Their last words");
  await expect(english).toHaveValue(`${own} Plus`);
  expect(await now()).toMatchObject({ name, description: { en: "Their last words" } });
  await save.click();
  await expect(drawer).toHaveCount(0);
  expect(await now()).toMatchObject({
    name: { en: `${own} Plus` },
    description: { en: "Their last words" },
  });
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
  // What it gives comes with the list of items, a moment after the row itself.
  await expect(rowOf(page, own)).toContainText("العنصر الذي يفتحه");
  const shown = await rowOf(page, own).innerText();

  const drawer = await open(page, own);
  const gold = drawer.getByLabel("ذهبية", { exact: true });
  const storedGold = Number(await gold.inputValue());
  const bronze = drawer.getByLabel("برونزية", { exact: true });
  const storedBronze = await bronze.inputValue();
  const name = drawer.getByLabel("الاسم بالعربية");
  const english = drawer.getByLabel("الاسم بالإنجليزية");
  const storedEnglish = await english.inputValue();
  const save = drawer.getByRole("button", { name: "حفظ", exact: true });
  await bronze.fill(String(storedGold));
  await name.fill("");
  await english.fill("");
  await save.click();
  await expect(
    drawer.getByText("اكتب أعدادًا صحيحة تتصاعد من البرونزية إلى الذهبية."),
  ).toBeVisible();
  await expect(drawer.getByText("اكتبه بالعربية أو الإنجليزية.")).toBeVisible();
  await expect(name).toBeFocused();
  await bronze.fill(storedBronze);
  await name.fill(`${own} جدًا`);
  await english.fill(storedEnglish);
  await gold.fill(String(storedGold + 1));
  // A higher number takes nothing from the players who have the medal, and the button says so.
  await expect(save).toHaveAccessibleDescription(/تبقى لمن حصل عليها/);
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

type Achievement = Readonly<{
  id: string;
  name: Both;
  bronze: number;
  silver: number;
  gold: number;
  item: unknown;
}>;

test("an achievement keeps the name a colleague gave it while its numbers were typed", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const own = ownOf(info.project.name).achievement.en;
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/catalog");
  const drawer = await open(page, own);
  const now = async () =>
    (
      await heldBy<{ achievements: readonly Achievement[] }>(page, "/catalog/achievements")
    ).achievements.find((one) => one.name.en.startsWith(own));
  const { id = "", name, bronze = 0, silver = 0, gold = 0, item } = (await now()) ?? {};
  const path = `/catalog/achievements/${id}`;
  const theirs = { ar: name?.ar, en: `${own} of theirs` };
  putBack = () =>
    colleague(page, "PUT", path, { name, bronze, silver, gold, item, confirmed: true });
  await colleague(page, "PUT", path, { name: theirs, bronze, silver, gold, item });
  await drawer.getByLabel("Gold", { exact: true }).fill(String(gold + 1));
  const save = drawer.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(drawer.getByLabel("Name in English")).toHaveValue(theirs.en);
  await expect(drawer.getByLabel("Gold", { exact: true })).toHaveValue(String(gold + 1));
  // The message stays until it is closed, so it stands over what the save is about to do, never on it.
  const message = await drawer.getByRole("alert").boundingBox();
  const line = await drawer
    .getByText(/^Gold · \d/)
    .last()
    .boundingBox();
  expect((message?.y ?? 0) + (message?.height ?? 0)).toBeLessThanOrEqual(line?.y ?? 0);
  expect(await now()).toMatchObject({ name: theirs, gold });
  await save.click();
  await expect(drawer).toHaveCount(0);
  expect(await now()).toMatchObject({ name: theirs, gold: gold + 1 });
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
    // What it gives comes with the list of items, a moment after the row itself.
    await expect(row).toContainText(words.unlocks);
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
  await expect(question).toContainText("Save the new XP awards?");
  await expect(question).toContainText(`From now on: Gold tier ${stored} → ${stored + 1} XP.`);
  await question.getByRole("button", { name: "Save XP awards" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(save).toHaveCount(0);
  await expect(gold).toHaveValue(String(stored + 1));

  await goBack(page, "XP");
  await expect(question).toContainText("Go back to the earlier XP awards?");
  await expect(question).toContainText(`Gold tier ${stored + 1} → ${stored} XP.`);
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(gold).toHaveValue(String(stored + 1));
  await goBack(page, "XP");
  await question.getByRole("button", { name: "Go back", exact: true }).click();
  await expect(page.getByText("Went back to the earlier version.")).toBeVisible();
  await expect(gold).toHaveValue(String(stored));
  await expectNoSidewaysScroll(page);
});

test("XP awards go out and come back only as the question named them, whatever a colleague saves meanwhile", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "the amounts are one shared document");
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/catalog?tab=amounts");
  const gold = page.getByLabel("Gold tier (XP)");
  const silver = page.getByLabel("Silver tier (XP)");
  await expect(gold).not.toHaveValue("");
  const now = async () =>
    (await heldBy<{ xp: Readonly<Record<string, number>> }>(page, "/catalog/amounts")).xp;
  const xp = await now();
  const { goldXp = 0, silverXp = 0 } = xp;
  const theirs = (part: Readonly<Record<string, number>>) =>
    colleague(page, "PUT", "/catalog/amounts", { xp: { ...xp, ...part } });
  const question = questionOf(page);
  const save = page.getByRole("button", { name: "Save", exact: true });
  putBack = () => theirs({});
  // An Arabic keyboard writes its own digits; they count as the same number.
  await gold.fill(
    String(goldXp + 1).replaceAll(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[Number(digit)] ?? ""),
  );
  await expect(gold).toHaveValue(String(goldXp + 1));
  await save.click();
  await expect(question).toContainText(`Gold tier ${goldXp} → ${goldXp + 1} XP.`);
  await theirs({ silverXp: silverXp + 1 });
  await question.getByRole("button", { name: "Save XP awards" }).click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(question).toHaveCount(0);
  expect(await now()).toEqual({ ...xp, silverXp: silverXp + 1 });
  await expect(silver).toHaveValue(String(silverXp + 1));
  await expect(gold).toHaveValue(String(goldXp + 1));
  await save.click();
  await expect(question).toContainText("Gold tier");
  await expect(question).not.toContainText("Silver tier");
  await question.getByRole("button", { name: "Save XP awards" }).click();
  await expect(save).toHaveCount(0);
  expect(await now()).toEqual({ ...xp, silverXp: silverXp + 1, goldXp: goldXp + 1 });

  // The way back takes the last change, whoever made it: only the one that the question was about.
  await goBack(page, "XP");
  await expect(question).toContainText(`Gold tier ${goldXp + 1} → ${goldXp} XP.`);
  await theirs({ silverXp: silverXp + 2, goldXp: goldXp + 1 });
  await question.getByRole("button", { name: "Go back", exact: true }).click();
  await expect(question).toHaveCount(0);
  await expect(silver).toHaveValue(String(silverXp + 2));
  expect(await now()).toEqual({ ...xp, silverXp: silverXp + 2, goldXp: goldXp + 1 });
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
  await expect(page.getByRole("group", { name: "XP chart" })).toBeVisible();
  await expectNoSidewaysScroll(page);

  const drawer = drawerOf(page);
  await page.getByRole("button", { name: "Add a title" }).click();
  // The "1" of "12" is no first level: the field goes on taking what is typed.
  await drawer.getByLabel("From level").pressSequentially("12");
  await expect(drawer.getByLabel("From level")).toHaveValue("12");
  // The digits of an Arabic keyboard are digits, and they stand where the caret is.
  await drawer.getByLabel("From level").press("ArrowLeft");
  await drawer.getByLabel("From level").pressSequentially("٣٤");
  await expect(drawer.getByLabel("From level")).toHaveValue("1342");
  await drawer.getByLabel("From level").fill("6");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer.getByText("Write it in Arabic or English.")).toBeVisible();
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

test("a level title is not saved over the one a colleague renamed: both stand in the page, and the next Save sends both", async ({
  page,
}, info) => {
  // One document for the whole platform: only the desktop run edits it, so two runs never cross.
  test.skip(info.project.name === "phone", "the level titles are one shared document");
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/catalog?tab=levels");
  const now = async () =>
    (
      await heldBy<{ titles: readonly Readonly<{ levelFrom: number; name: Both }>[] }>(
        page,
        "/catalog/level-titles",
      )
    ).titles;
  const titles = await now();
  const names = async () => (await now()).map(({ name }) => name.en);
  const shipped = titles.map(({ name }) => name.en);
  const [first = "", second = "", third = "", ...others] = shipped;
  putBack = () => colleague(page, "PUT", "/catalog/level-titles", { titles });
  await page.getByRole("button", { name: `Edit ${third}` }).click();
  const drawer = drawerOf(page);
  await colleague(page, "PUT", "/catalog/level-titles", {
    titles: titles.map((title, at) =>
      at === 1 ? { ...title, name: { ...title.name, en: `${second} of theirs` } } : title,
    ),
  });
  await drawer.getByLabel("Name in English").fill(`${third} of mine`);
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(drawer).toHaveCount(0);
  expect(await names()).toEqual([first, `${second} of theirs`, third, ...others]);
  await expect(page.getByRole("region", { name: `${second} of theirs` })).toBeVisible();
  await expect(page.getByRole("region", { name: `${third} of mine` })).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  expect(await names()).toEqual([first, `${second} of theirs`, `${third} of mine`, ...others]);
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
  const save = drawer.getByRole("button", { name: "Save", exact: true });
  await expect(save).toHaveAccessibleDescription(/Every player, when they next open the app$/);
  await save.click();
  await expect(question).toContainText("Save the XP table?");
  await question.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(top).toContainText((stored + 1).toLocaleString("en"));

  // The way back names the levels it lowers (the API's refusal), not only that it cannot be undone.
  await goBack(page, "XP chart");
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
  // One search for the whole catalog, from any tab.
  const search = searchOf(page);
  await search.fill("حلقة البوصلة");
  await expect(rowOf(page, "حلقة البوصلة")).toContainText("رحّالة");
  await search.fill(own.en);
  await expect(rowOf(page, own.ar)).toContainText(own.level);
  await expectNoSidewaysScroll(page);

  // It opens on its own tab, which is there once the drawer closes; the last items are one press further down.
  const drawer = await open(page, own.ar);
  await expect(page).toHaveURL(/tab=items/);
  const english = drawer.getByLabel("الاسم بالإنجليزية");
  await english.fill(`${own.en} II`);
  await expect(drawer.getByRole("group", { name: "في التطبيق" })).toContainText(`${own.en} II`);
  await drawer.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText("حُفظت", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "المزيد", exact: true }).click();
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

test("one search looks through every tab; what it finds opens on its own, and Back leads to the words again", async ({
  page,
}, info) => {
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/catalog?tab=templates");
  const search = searchOf(page);
  await search.fill("compass ring");
  const partOf = (name: string): Locator => page.getByRole("region", { name });
  // The item under the name of its tab, and the achievement that gives it under that of its own.
  const item = partOf("Items").getByRole("link", { name: "Compass ring", exact: true });
  await expect(item).toBeVisible();
  await expect(partOf("Achievements")).toContainText("Compass ring");
  await expect(page.getByRole("button", { name: "New template" })).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  await item.click();
  const drawer = drawerOf(page);
  await expect(drawer.getByRole("heading", { name: "Compass ring", level: 2 })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(page).toHaveURL(/tab=items/);
  await expect(search).toHaveValue("");
  await expect(page.getByRole("button", { name: "New item" })).toBeVisible();
  await page.goBack();
  await expect(search).toHaveValue("compass ring");
  await expect(item).toBeVisible();

  await search.fill("no such thing");
  await expect(page.getByRole("main").getByText("No matches", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear the search" }).click();
  await expect(search).toHaveValue("");
});

test("an organizer who is not a Questify admin does not find the catalog", async ({
  page,
}, info) => {
  await openBuilder(page, info.project.name);
  const response = await page.goto("/ar/console/catalog");
  expect(response?.status()).toBe(404);
});
