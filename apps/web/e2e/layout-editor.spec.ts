import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  choose,
  expectNoSidewaysScroll,
  openDesign,
  orderOf,
  rowOf,
  save,
  saveButton,
} from "#e2e/design-center.ts";
import { expectBar, onPhone } from "#e2e/live-phone.ts";

/**
 * What stands where in an event's app (T-606, FR-1749, FR-1750, FR-1764, FR-1835): the rows of Home, the bar and the info
 * page move from their menu, by the keyboard and by hand, and hide; the town at the top of Home never moves; what players
 * always need has a lock, on the page and at the server. The organizer's own words (T-610, T-613) are written in place
 * under their row, on the phone at once, checked when Save is pressed, and kept by a Reset.
 */

const HOME = "In your order";
const BAR = "Bottom bar";
const INFO = "Event info page";

/** The list of a new event's Home, in Questify's order. */
const NEW_HOME = [
  "Live moments",
  "Goal",
  "Banner",
  "Announcements",
  "Quick links",
  "Extra page",
  "Day streak",
  "Featured",
  "Ranking",
  "Top 3 podium",
  "Sponsors",
  "History and event info",
];
const sponsorsPlace = NEW_HOME.indexOf("Sponsors");

/** The bar of a new event, as its players see it. */
const NEW_BAR = ["Home", "Quests", "Scan", "Map", "Rewards"];

/** What a text in neither language says under its two fields. */
const NEITHER = "Write it in Arabic or English.";

/** The open words of a row, by the name the row has then. */
const wordsOf = (page: Page, name: string | RegExp): Locator =>
  page.getByRole("group", { name, exact: true });
/** Opens the words of a row. */
const edit = (list: Locator, name: string) =>
  rowOf(list, name).getByRole("button", { name, exact: true }).click();
const done = (words: Locator) => words.getByRole("button", { name: "Done editing" }).click();

test("rows move from their menu and hide, the phone follows at once, and one Save keeps it", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await openDesign(page, info.project.name, "layout");
  await expect(page.getByRole("heading", { name: "Layout", level: 1 })).toBeVisible();
  const bar = orderOf(page, BAR);
  const home = orderOf(page, HOME);
  // The same five as in the bar, in the bar's order: Scan keeps its middle, and the map its place beside the quests.
  await expect(bar.getByRole("listitem")).toContainText(NEW_BAR);
  await expect(saveButton(page)).toHaveCount(0);

  await choose(page, "Rewards", "Move up");
  await expect(page.getByText("Rewards, 2 of 5")).toBeAttached();
  await expect(bar.getByRole("listitem")).toContainText([
    "Home",
    "Rewards",
    "Scan",
    "Quests",
    "Map",
  ]);
  // The keyboard alone: the menu gives the focus back to its row, wherever the row stands by then.
  const more = page.getByRole("button", { name: "More actions: Rewards", exact: true });
  await expect(more).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Move up" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Rewards, 1 of 5")).toBeAttached();
  await expect(more).toBeFocused();
  const moved = ["Rewards", "Home", "Scan", "Quests", "Map"];
  await expect(bar.getByRole("listitem")).toContainText(moved);
  await onPhone(page, (app) => expectBar(app, moved));

  await rowOf(home, "Sponsors").getByRole("checkbox", { name: "Show Sponsors" }).uncheck();
  await rowOf(bar, "Rewards").getByRole("checkbox", { name: "Show Rewards" }).uncheck();
  await onPhone(page, (app) => expectBar(app, ["Home", "Quests", "Scan", "Map"]));
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(bar.getByRole("listitem")).toContainText(NEW_BAR);
  await expect(
    rowOf(home, "Sponsors").getByRole("checkbox", { name: "Show Sponsors" }),
  ).toBeChecked();
  await onPhone(page, (app) => expectBar(app, NEW_BAR));

  await choose(page, "Rewards", "Move up");
  await rowOf(home, "Sponsors").getByRole("checkbox", { name: "Show Sponsors" }).uncheck();
  await save(page);
  await page.reload();
  await expect(bar.getByRole("listitem")).toContainText([
    "Home",
    "Rewards",
    "Scan",
    "Quests",
    "Map",
  ]);
  await expect(
    rowOf(home, "Sponsors").getByRole("checkbox", { name: "Show Sponsors" }),
  ).not.toBeChecked();
});

test("a row is carried to its place by its handle, and Escape puts it back", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "this check carries with a mouse");
  test.setTimeout(120_000);
  await openDesign(page, info.project.name, "layout");
  const home = orderOf(page, HOME);
  const rows = home.getByRole("listitem");
  await expect(rows).toContainText(NEW_HOME);
  const grip = rowOf(home, "Sponsors").getByTitle("Drag Sponsors");

  await carry(page, grip, rowOf(home, "Live moments"));
  await expect(page.getByText(`Sponsors, 1 of ${NEW_HOME.length}`)).toBeAttached();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(rows.first()).toContainText("Live moments");
  await expect(saveButton(page)).toHaveCount(0);

  await carry(page, grip, rowOf(home, "Live moments"));
  await page.mouse.up();
  await expect(rows.first()).toContainText("Sponsors");
  await expect(rows.nth(1)).toContainText("Live moments");
  await expect(saveButton(page)).toBeVisible();
});

/** Takes a row by its handle and holds it over the upper half of another. */
async function carry(page: Page, grip: Locator, over: Locator): Promise<void> {
  // The page may have rolled on under the row that was carried last.
  await grip.scrollIntoViewIfNeeded();
  const from = await grip.boundingBox();
  const to = await over.boundingBox();
  if (from === null || to === null) throw new Error("The rows are not on the page");
  const x = from.x + from.width / 2;
  await page.mouse.move(x, from.y + from.height / 2);
  await page.mouse.down();
  const start = await page.evaluate(() => window.scrollY);
  await page.mouse.move(x, to.y + 4, { steps: 12 });
  // Near the window's edge the page rolls on under the row in the hand, so the hand follows the place it goes to.
  await expect(async () => {
    const rolled = (await page.evaluate(() => window.scrollY)) - start;
    const y = to.y + 4 - rolled;
    await page.mouse.move(x, Math.max(y, 1));
    expect(y, "the place is in the window").toBeGreaterThan(0);
    const later = await page.evaluate(
      () =>
        new Promise<number>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.scrollY))),
        ),
    );
    expect(later - start, "the page stands still").toBe(rolled);
  }).toPass();
}

test("the town never moves, and what players always need has a lock, on the page and at the server", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const { api, pages } = await openDesign(page, info.project.name, "layout");
  for (const [list, name] of [
    ["Always first", "Name and lanterns"],
    ["Always first", "Points and rank"],
    ["Always first", "Prizes and answers"],
    [HOME, "History and event info"],
    [BAR, "Home"],
    [BAR, "Scan"],
    [INFO, "Official rules"],
  ] as const) {
    const row = rowOf(orderOf(page, list), name);
    // oxlint-disable-next-line no-await-in-loop -- one page, each row named when it is wrong.
    await expect(row.getByRole("img", { name: "Always shown" }), name).toBeVisible();
    // oxlint-disable-next-line no-await-in-loop
    await expect(row.getByRole("checkbox"), name).toHaveCount(0);
  }
  // The map comes and goes with its feature: its row leads to where that is switched.
  const map = rowOf(orderOf(page, BAR), "Map");
  await expect(map.getByRole("checkbox")).toHaveCount(0);
  await expect(map.getByRole("link", { name: "Features" })).toHaveAttribute(
    "href",
    `${pages}/features`,
  );
  const town = orderOf(page, "Always first");
  await expect(town.getByRole("button")).toHaveCount(0);
  await town.getByRole("checkbox", { name: "Show Event countdown" }).uncheck();
  await save(page);
  await page.reload();
  await expect(town.getByRole("checkbox", { name: "Show Event countdown" })).not.toBeChecked();

  // Behind the page's back: the layout as it is, with the scanner hidden.
  const answer = await page.evaluate(async (address) => {
    const read = (await (await fetch(address)).json()) as {
      event: { layout: { bar: { hidden: string[] } } };
    };
    const { layout } = read.event;
    const response = await fetch(`${address}/layout`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...layout, bar: { ...layout.bar, hidden: ["scan"] } }),
    });
    return [response.status, ((await response.json()) as { code?: string }).code];
  }, api);
  expect(answer).toEqual([422, "layout_item_protected"]);
});

test("a text card and a banner slide are written in place, checked at Save, kept, and taken away", async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  await openDesign(page, info.project.name, "layout");
  const home = orderOf(page, HOME);

  await page.getByRole("button", { name: "Add text card" }).click();
  const card = wordsOf(page, /^(Text card|Welcome)$/);
  await expect(card.getByRole("textbox").first()).toBeFocused();
  await saveButton(page).click();
  await expect(card.getByText(NEITHER)).toBeVisible();
  await expect(card.getByLabel("Text (English)")).toBeFocused();
  await card.getByLabel("Title (English)", { exact: true }).fill("Welcome");
  await card.getByLabel("Text (English)").fill("Registration is in the main hall");
  await expect(card.getByText(NEITHER)).toHaveCount(0);
  // One language is enough: the other field shows what stands in for it, and a mark says so.
  await expect(card.getByLabel("Title (Arabic)", { exact: true })).toHaveAttribute(
    "placeholder",
    /Welcome/,
  );
  await expect(card.getByText("Only in English")).toHaveCount(2);
  // The phone speaks the language somebody writes in.
  await card.getByLabel("Text (Arabic)").fill("التسجيل في القاعة الرئيسية");
  await expect(card.getByText("Only in English")).toHaveCount(1);
  await done(card);
  await expect(
    rowOf(home, "Welcome").getByRole("button", { name: "Welcome", exact: true }),
  ).toBeFocused();
  await onPhone(page, async (app) => {
    await expect(app.getByText("التسجيل في القاعة الرئيسية")).toBeAttached();
    await expect(app.getByText("Welcome").first()).toBeAttached();
  });

  await edit(home, "Banner");
  const banner = wordsOf(page, "Banner");
  await banner.getByRole("button", { name: "Add slide" }).click();
  await banner.getByLabel("Title (English)", { exact: true }).fill("Big day");
  await banner.getByLabel("Tap opens").selectOption("link");
  await banner.getByLabel("Link", { exact: true }).fill("javascript:alert(1)");
  // Its words are closed and another page is open: Save leads back to what is wrong and opens it.
  await done(banner);
  await page.locator("main nav").getByRole("link", { name: "Words" }).click();
  await expect(page.getByRole("heading", { name: "Words", level: 1 })).toBeVisible();
  await saveButton(page).click();
  await expect(page.getByRole("heading", { name: "Layout", level: 1 })).toBeVisible();
  await expect(banner.getByText("Enter a full link that starts with https.")).toBeVisible();
  await expect(banner.getByLabel("Link", { exact: true })).toBeFocused();
  await banner.getByLabel("Link", { exact: true }).fill("https://example.com/day");
  await save(page);

  await page.reload();
  await expect(rowOf(home, "Welcome")).toBeVisible();
  await onPhone(page, async (app) => {
    await expect(app.getByText("Big day").first()).toBeAttached();
    await expect(app.getByText("Registration is in the main hall")).toBeAttached();
  });

  await choose(page, "Welcome", "Remove");
  const question = page.getByRole("alertdialog", { name: "Remove this card?" });
  await question.getByRole("button", { name: "Remove" }).click();
  await expect(rowOf(home, "Welcome")).toHaveCount(0);
  await save(page);
  await page.reload();
  await expect(rowOf(home, "Banner")).toBeVisible();
  await expect(rowOf(home, "Welcome")).toHaveCount(0);
});

test("Reset brings back Questify's order after a question and keeps the organizer's words", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await openDesign(page, info.project.name, "layout");
  const home = orderOf(page, HOME);
  await page.getByRole("button", { name: "Add text card" }).click();
  const card = wordsOf(page, "Text card");
  await card.getByLabel("Text (English)").fill("Doors open at nine");
  await done(card);
  await choose(page, "Sponsors", "Move up");
  await choose(page, "Rewards", "Move up");
  await save(page);
  await expect(home.getByRole("listitem").nth(sponsorsPlace - 1)).toContainText("Sponsors");

  await choose(page, "Layout", "Reset");
  const question = page.getByRole("alertdialog", { name: "Reset the layout?" });
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(home.getByRole("listitem").nth(sponsorsPlace - 1)).toContainText("Sponsors");

  await choose(page, "Layout", "Reset");
  await question.getByRole("button", { name: "Reset" }).click();
  await expect(home.getByRole("listitem").nth(sponsorsPlace)).toContainText("Sponsors");
  await expect(home.getByRole("listitem").last()).toContainText("Text card");
  await expect(orderOf(page, BAR).getByRole("listitem")).toContainText(NEW_BAR);
  await save(page);
});

test("the info page is put in order and written: About, a question and a contact", async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  await openDesign(page, info.project.name, "layout");
  const sections = orderOf(page, INFO);
  await expect(sections.getByRole("listitem")).toContainText([
    "About",
    "Venue",
    "When",
    "Schedule link",
    "FAQ",
    "Contact",
    "Official rules",
  ]);

  await edit(sections, "About");
  await wordsOf(page, "About").getByLabel("Text (English)").fill("A day of games for everyone");
  // The phone goes to the page the words are on.
  await onPhone(page, async (app) => {
    await expect(app.getByText("A day of games for everyone")).toBeVisible();
  });

  await edit(sections, "FAQ");
  const faq = wordsOf(page, "FAQ");
  await expect(wordsOf(page, "About")).toHaveCount(0);
  await faq.getByRole("button", { name: "Add question" }).click();
  await faq.getByLabel("Question (English)").fill("Is parking free?");
  await saveButton(page).click();
  await expect(faq.getByText(NEITHER)).toBeVisible();
  await expect(faq.getByLabel("Answer (English)")).toBeFocused();
  await faq.getByLabel("Answer (English)").fill("Yes, in lot B.");

  await edit(sections, "Contact");
  const contact = wordsOf(page, "Contact");
  await contact.getByRole("button", { name: "Add contact" }).click();
  await contact.getByLabel("Label (English)").fill("Front desk");
  await contact.getByLabel("Phone number").fill("tel:123");
  await saveButton(page).click();
  await expect(contact.getByLabel("Phone number")).toBeFocused();
  await expect(contact.getByLabel("Phone number")).toHaveAttribute("aria-invalid", "true");
  await contact.getByLabel("Phone number").fill("050 123 4567");
  await done(contact);
  await choose(page, "Contact", "Move up");
  await onPhone(page, async (app) => {
    await expect(app.getByText("Is parking free?")).toBeAttached();
    await expect(app.getByText("Front desk")).toBeAttached();
  });
  await save(page);
  await page.reload();
  await expect(sections.getByRole("listitem")).toContainText([
    "About",
    "Venue",
    "When",
    "Schedule link",
    "Contact",
    "FAQ",
    "Official rules",
  ]);
});

test("the extra page is written part by part, checked at Save, seen on the phone, and taken away", async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  await openDesign(page, info.project.name, "layout");
  const home = orderOf(page, HOME);
  await expect(rowOf(home, "Extra page")).toContainText("Empty");

  await edit(home, "Extra page");
  const extra = wordsOf(page, "Extra page");
  await extra.getByRole("button", { name: "Add the page" }).click();
  await expect(extra.getByRole("textbox").first()).toBeFocused();
  await saveButton(page).click();
  await expect(extra.getByText(NEITHER)).toBeVisible();
  await extra.getByLabel("Title (English)", { exact: true }).fill("Venue rules");
  await extra.getByLabel("Text (English)").fill("No bags inside the hall.");
  await extra.getByRole("button", { name: "Add list" }).click();
  await extra.getByLabel("Items (English), one per line").fill("ID card\nTicket");
  await extra.getByRole("button", { name: "Add link" }).click();
  await extra.getByLabel("Label (English)").fill("Hall map");
  await extra.getByLabel("Link", { exact: true }).fill("http://example.com/map");
  await saveButton(page).click();
  await expect(extra.getByLabel("Link", { exact: true })).toBeFocused();
  await extra.getByLabel("Link", { exact: true }).fill("https://example.com/map");
  await onPhone(page, async (app) => {
    await expect(app.getByText("No bags inside the hall.")).toBeVisible();
    await expect(app.getByText("ID card")).toBeAttached();
    await expect(app.getByText("Hall map")).toBeAttached();
  });
  await save(page);

  await page.reload();
  await expect(rowOf(home, "Extra page")).not.toContainText("Empty");
  await choose(page, "Extra page", "Remove");
  const question = page.getByRole("alertdialog", { name: "Remove the extra page?" });
  await question.getByRole("button", { name: "Remove" }).click();
  await expect(rowOf(home, "Extra page")).toContainText("Empty");
  await save(page);
});

test("the page reads right to left in Arabic without sideways scrolling, its words open", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openDesign(page, info.project.name, "layout", "ar");
  await expect(page.getByRole("heading", { name: "الشاشات", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(orderOf(page, "الشريط السفلي").getByRole("listitem")).toContainText([
    "الرئيسية",
    "المهام",
    "المسح",
    "الخريطة",
    "الجوائز",
  ]);
  const sections = orderOf(page, "صفحة معلومات الفعالية");
  await expect(sections.getByRole("listitem")).toHaveCount(7);
  await edit(sections, "الأسئلة الشائعة");
  await page.getByRole("button", { name: "إضافة سؤال" }).click();
  await expect(page.getByLabel("السؤال (العربية)")).toBeFocused();
  await expectNoSidewaysScroll(page);
  await edit(orderOf(page, "بترتيبك"), "الصفحة الإضافية");
  await page.getByRole("button", { name: "إضافة الصفحة" }).click();
  await expect(page.getByRole("button", { name: "إضافة قائمة" })).toBeVisible();
  await expectNoSidewaysScroll(page);
});
