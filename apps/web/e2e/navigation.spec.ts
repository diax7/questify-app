import { expect, test, type Page } from "@playwright/test";
import { control, createEvent } from "#e2e/layout-fill.ts";
import { expectNavReachable, readBrokenImages } from "#e2e/layout.ts";
import { freshAddress, signUp } from "#e2e/mail.ts";
import {
  closeMenu,
  eventInBar,
  lineNamed,
  menuButton,
  menuLink,
  menuOf,
  openAccount,
  openFromMenu,
  openMenu,
  openTab,
  tabNamed,
} from "#e2e/nav.ts";
import {
  expectSameDocument,
  expectSameShell,
  markDocument,
  markShell,
} from "#e2e/same-document.ts";

/**
 * Moving around the dashboard stays inside the app (T-599c): a link between its pages changes the page in place, with
 * the top bar and the menu staying on screen, and never loads the document again. An event's menu follows the event's
 * life: groups that fold, tabs over the pages that belong together, a search, and on a phone a bar of four pages while
 * the event is live. What belongs to the signed-in person is behind one button in the top bar.
 */
const PASSWORD = "an organizer's own pass phrase";

/** Signs up a new organizer and lands on the home page. */
async function signUpOwner(page: Page, project: string): Promise<void> {
  const email = `nav.${project}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@riyadh.test`;
  await freshAddress(page);
  await signUp(page, "Najd Nav Co", email, PASSWORD);
}

/** Signs up, creates a draft event and opens its overview. */
async function openEvent(page: Page, project: string): Promise<{ eventId: string; at: string }> {
  await freshAddress(page);
  const { organizerId, eventId } = await createEvent(page, project);
  const at = `/en/organizers/${organizerId}/events/${eventId}`;
  await page.goto(at);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  return { eventId, at };
}

/** The page at `path` is drawn (the loading skeleton has no heading) in the marked document and the marked frame. */
async function expectArrived(page: Page, path: RegExp, where: string): Promise<void> {
  await expect(page).toHaveURL(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectSameDocument(page, where);
  await expectSameShell(page, where);
}

/** Opens a page by its link in the menu, which then says that it is the open one. */
async function goTo(page: Page, link: string, path: RegExp): Promise<void> {
  await openFromMenu(page, link);
  await expectArrived(page, path, `after opening ${link}`);
  await expect(await menuLink(page, link)).toHaveAttribute("aria-current", "page");
  await closeMenu(page);
}

/** Opens a sister page by its tab. The link in the menu that both belong to stays lit. */
async function goToTab(page: Page, tab: string, link: string, path: RegExp): Promise<void> {
  await openTab(page, tab);
  await expectArrived(page, path, `after opening the tab ${tab}`);
  await expect(tabNamed(page, tab)).toHaveAttribute("aria-current", "page");
  await expect(await menuLink(page, link)).toHaveAttribute("aria-current", "true");
  await closeMenu(page);
}

const BRAND = /^Questify( Dashboard| Console)?$/;

test("moving between the dashboard's pages never loads the document again", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const { eventId } = await openEvent(page, info.project.name);
  await markDocument(page);
  await markShell(page);

  await openMenu(page);
  const search = page.getByRole("searchbox", { name: "Page or event" });
  await search.fill("poster");
  await expect(menuOf(page).getByRole("link")).toHaveCount(1);
  await expect(menuOf(page).getByRole("link")).toContainText("QR codes");
  await search.fill("no matching page");
  await expect(menuOf(page).getByText("No matches")).toBeVisible();
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await goTo(page, "Quests", /\/events\/[^/]+\/quests$/);
  // A page change names the page in the tab title (which a screen reader's route announcement reads); on a desktop the
  // heading takes focus, on a phone focus stays on Menu where the sheet put it.
  const heading = page.getByRole("heading", { level: 1 });
  const name = (await heading.innerText()).trim();
  await expect(page).toHaveTitle(new RegExp(`^${name} · `));
  if (info.project.name === "desktop") {
    await expect(heading).toBeFocused();
  }
  await goTo(page, "Rewards shop", /\/events\/[^/]+\/rewards$/);
  await expect(page).not.toHaveTitle(new RegExp(`^${name} · `));
  await goToTab(page, "Souvenirs", "Rewards shop", /\/events\/[^/]+\/souvenirs$/);
  await goTo(page, "Inbox", /\/events\/[^/]+\/inbox$/);
  await goToTab(page, "Flagged", "Inbox", /\/events\/[^/]+\/flags$/);
  await goTo(page, "Overview", /\/events\/[0-9a-f-]{36}$/);

  // The search finds a page by another word for it, and Enter opens the first one.
  await openMenu(page);
  await search.fill("push");
  await search.press("Enter");
  await expectArrived(page, /\/events\/[^/]+\/announcements$/, "after the search");

  // The team page is in the organizer's own frame, not the event's: its shell is new here, then stays.
  await (await openAccount(page)).getByRole("menuitem", { name: "Team", exact: true }).click();
  await expect(page).toHaveURL(/\/organizers\/[^/]+\/team$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectSameDocument(page, "after opening Team");
  await markShell(page);
  await goTo(page, "Events", /\/organizers\/[^/]+\/events$/);

  // The search over a list follows an address that was changed elsewhere. Its own text goes into the address a moment
  // after the last letter, and the letters typed while it is on its way are not lost.
  await page.evaluate(() => window.history.replaceState(null, "", "?q=La"));
  const find = page.locator("main").getByRole("searchbox");
  await expect(find).toHaveValue("La");
  await find.press("End");
  await find.pressSequentially("yout Fest", { delay: 320 });
  await expect(find).toHaveValue("Layout Fest");
  await expect(page).toHaveURL(/\/events\?q=Layout\+Fest$/);

  // A link inside a page (the events list opens its event) and the logo link of the top bar.
  await page.locator("main").getByRole("link", { name: "Layout Fest" }).first().click();
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
  await expect(menuOf(page)).toBeAttached();
  await expectSameDocument(page, "after opening an event from the list");
  await page.getByRole("banner").getByRole("link", { name: BRAND }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectSameDocument(page, "after the logo link");
  const mine = await openAccount(page);
  await mine.getByRole("menuitem", { name: "My account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "My account", level: 1 })).toBeVisible();
  await expectSameDocument(page, "after My account");

  // The console shares the document too: Home links to it for an admin.
  await control(page, "/make-admin", { eventId });
  await page.getByRole("banner").getByRole("link", { name: BRAND }).click();
  await page.locator("main").getByRole("link", { name: "Questify console" }).click();
  await expect(page).toHaveURL(/\/en\/console$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectSameDocument(page, "after opening the console");
});

/** The groups of an event's menu, in the order of its life. Inviting is one page, so it is a link of its own. */
const GROUPS = ["Build", "Run", "Rewards", "Reports"];

test("an event's menu opens the groups that matter now, keeps what someone folded, and needs no scroll bar", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "A phone's sheet opens the open page's group alone");
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { eventId, at } = await openEvent(page, info.project.name);
  const group = (name: string) => menuOf(page).getByRole("button", { name: lineNamed(name) });
  const expectOpen = async (open: readonly string[]) => {
    for (const name of GROUPS) {
      await expect(group(name), name).toHaveAttribute("aria-expanded", `${open.includes(name)}`);
    }
    expect(await menuOf(page).getByRole("link").count(), "links in sight").toBeLessThanOrEqual(18);
    await expect(menuOf(page).getByRole("link", { name: lineNamed("Invite") })).toBeVisible();
    const over = await menuOf(page).evaluate((menu) => menu.scrollHeight - menu.clientHeight);
    expect(over, "the menu fits the window").toBeLessThanOrEqual(0);
  };

  await expectOpen(["Build", "Rewards"]);
  await group("Rewards").click();
  await expectOpen(["Build"]);
  await page.reload();
  await expectOpen(["Build"]);

  await control(page, "/event-status", { eventId, status: "live" });
  await page.reload();
  await expectOpen(["Run"]);
  // The group of the open page always stands open, whatever was folded.
  await page.goto(`${at}/rewards`);
  await expectOpen(["Run", "Rewards"]);
});

test("the desktop menu scrolls on its own when it gets more links, and shows the open page", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "The column is the desktop's navigation");
  test.setTimeout(150_000);
  await openEvent(page, info.project.name);
  const column = menuOf(page);

  // Twelve more links at the top of the first group, copies of its first line: the column outgrows the screen.
  await (
    await menuLink(page, "Details")
  ).evaluate((link) => {
    const line = link.closest("li");
    const extras = Array.from({ length: 12 }, (_, index) => {
      const extra = line?.cloneNode(true) as HTMLLIElement;
      extra.firstElementChild?.removeAttribute("aria-current");
      extra.firstElementChild?.replaceChildren(`Extra page ${index + 1}`);
      return extra;
    });
    line?.before(...extras);
  });
  const overflow = await column.evaluate((nav) => nav.scrollHeight - nav.clientHeight);
  expect(overflow, "the column scrolls on its own").toBeGreaterThan(0);

  // The last link is below the fold. Back and forward change the page without the column's help: the open page's link
  // must be brought into view by the shell itself, with the page still fitting the screen.
  await markDocument(page);
  await markShell(page);
  await goTo(page, "Double points", /\/events\/[^/]+\/boosts$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
  await column.evaluate((nav) => {
    nav.scrollTop = 0;
  });
  await page.goForward();
  await expect(page).toHaveURL(/\/boosts$/);
  const last = column.getByRole("link", { name: "Double points", exact: true });
  await expect(last).toHaveAttribute("aria-current", "page");
  await expect(last).toBeInViewport();
  await expectNavReachable(page, "with twelve more links");

  // The keyboard reaches a link above it, and the column scrolls back to it.
  const first = column.getByRole("link", { name: "Extra page 1", exact: true });
  await first.focus();
  await expect(first).toBeInViewport();
});

test("the top bar shows the logo, and one button with everything about the signed-in person", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await signUpOwner(page, info.project.name);
  const bar = page.getByRole("banner");

  const logo = bar.getByRole("img", { name: "Questify" });
  await expect(logo).toBeVisible();
  const symbol = logo.locator("img");
  expect(await symbol.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(bar).not.toContainText("Questify dashboard");
  expect(await readBrokenImages(page)).toEqual([]);

  const button = bar.getByRole("button", { name: "Account" });
  if (info.project.name === "desktop") {
    await button.hover();
    await expect
      .poll(() => button.evaluate((element) => getComputedStyle(element, "::after").opacity))
      .toBe("1");
    const tip = await button.evaluate((element) => getComputedStyle(element, "::after").content);
    expect(tip).toBe('"Account"');
  }
  const menu = await openAccount(page);
  for (const line of ["My account", "New organizer", "Switch to العربية", "Sign out"]) {
    await expect(menu.getByRole("menuitem", { name: line, exact: true })).toBeVisible();
  }

  // The keyboard alone: the arrows move and go round, Escape closes the menu and gives the button its focus back.
  await page.keyboard.press("Home");
  await expect(menu.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(menu.getByRole("menuitem", { name: "Sign out" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();

  await page.goto("/ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const inArabic = await openAccount(page);
  for (const line of ["حسابي", "التبديل إلى English", "تسجيل الخروج"]) {
    await expect(inArabic.getByRole("menuitem", { name: line, exact: true })).toBeVisible();
  }
});

test("on a phone a tap on any link in the menu sheet closes it and puts focus back on Menu", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "phone", "The menu sheet is the phone's navigation");
  test.setTimeout(120_000);
  await signUpOwner(page, info.project.name);
  await page.getByRole("link", { name: "Events" }).click();
  await expect(page).toHaveURL(/\/organizers\/[^/]+\/events$/);
  const menu = menuButton(page);

  // The open page's own link changes nothing in the address, and still closes the sheet.
  await openFromMenu(page, "Events");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeFocused();

  // A link to another page closes it when the page changes, the shell staying where it is.
  await markDocument(page);
  await openFromMenu(page, "Team");
  await expect(page).toHaveURL(/\/organizers\/[^/]+\/team$/);
  await expectSameDocument(page, "after opening Team");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeFocused();
});

test("while the event is live, what waits is counted in the menu, and a phone gets a bar of four pages", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const { eventId, at } = await openEvent(page, info.project.name);
  await control(page, "/event-status", { eventId, status: "live" });
  await control(page, "/submitted", {
    eventId,
    usernames: [`waits_${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`],
    texts: ["A photo of the lion statue"],
  });
  await page.reload();
  const bar = page.getByRole("navigation", { name: "Right now" });

  if (info.project.name === "desktop") {
    await expect(bar).toBeHidden();
    await expect(menuOf(page).getByRole("link", { name: /^Inbox/ })).toContainText("(waiting: 1)");
    // A folded group says how much waits inside it.
    await menuOf(page).getByRole("button", { name: "Run" }).click();
    await expect(menuOf(page).getByRole("button", { name: /^Run/ })).toContainText("(waiting: 1)");
    return;
  }
  await expect(bar.getByRole("link")).toHaveCount(4);
  await expect(bar.getByRole("link", { name: /^Inbox/ })).toContainText("(waiting: 1)");
  await markDocument(page);
  await markShell(page);
  await bar.getByRole("link", { name: "Control" }).click();
  await expectArrived(page, /\/events\/[^/]+\/control$/, "after the bar's Control");
  await expect(bar.getByRole("link", { name: "Control" })).toHaveAttribute("aria-current", "page");
  // The bar's own Menu button opens the whole menu, and gets the focus back.
  await openMenu(page);
  await expect(menuOf(page)).toBeVisible();
  // The button is the last thing on the page, so the menu takes the focus, by its name, and the next Tab goes on inside.
  await expect(page.getByRole("region", { name: "Menu", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("#shell-drawer :focus")).toHaveCount(1);
  await closeMenu(page);
  await expect(bar.getByRole("button", { name: "Menu" })).toBeFocused();
  await page.goto(at);
  await expect(bar.getByRole("link", { name: /^Overview/ })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

/** What is open over the page starts under the top bar, its dimmed ground too, so the event's name stays in sight. */
async function expectUnderBar(page: Page): Promise<void> {
  const bar = await page.getByRole("banner").boundingBox();
  const foot = (bar?.y ?? -1) + (bar?.height ?? 0);
  expect(bar?.y, "the top bar is in sight").toBe(0);
  const open = page.locator("dialog[open]");
  await expect.poll(async () => (await open.boundingBox())?.y).toBeGreaterThanOrEqual(foot - 1);
  const ground = await open.evaluate((over) =>
    Number.parseFloat(getComputedStyle(over, "::backdrop").top),
  );
  expect(Math.abs(ground - foot), "the dimmed ground starts under the bar").toBeLessThanOrEqual(1);
}

test("a phone's top bar says which event is open and how it stands, also over a drawer, and switches", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "phone", "A wide window says it over the menu");
  test.setTimeout(150_000);
  const { eventId, at } = await openEvent(page, info.project.name);
  await markDocument(page);
  await markShell(page);
  const here = eventInBar(page);
  await expect(here).toContainText("Layout Fest");
  await expect(here).toContainText("Not activated yet");
  // Beside a title it stands on Overview alone, where it leads to what is needed.
  const chip = page.getByRole("main").getByRole("link", { name: "Not activated yet" });
  await expect(chip).toBeVisible();
  await goTo(page, "Features", /\/features$/);
  await expect(here).toContainText("Not activated yet");
  await expect(chip).toHaveCount(0);

  await here.press("Enter");
  const events = page.getByRole("menu", { name: "Switch event" });
  // The events are read once it is open: when the line that says so goes, the focus stays in the menu.
  await expect(events.getByRole("menuitem", { name: "Loading…" })).toHaveCount(0);
  await expect(events.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("End");
  await expect(events.getByRole("menuitem", { name: "New event" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(events).toBeHidden();
  await expect(here).toBeFocused();

  await control(page, "/event-status", { eventId, status: "live" });
  await page.goto(`${at}/control?edit=announce`);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(here).toContainText("Live");
  await expectUnderBar(page);
});

test("an edit that is not saved asks before Back and before a link of the menu drop it", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const { at } = await openEvent(page, info.project.name);
  await markDocument(page);
  await goToDetails(page);
  const name = page.getByLabel("Name in English", { exact: true });
  await name.fill("Layout Fest, renamed");
  const asking = page.getByRole("alertdialog");

  await page.goBack();
  await expect(asking).toContainText("Discard unsaved changes?");
  if (info.project.name === "phone") {
    await expectUnderBar(page);
  }
  await asking.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/details$/);
  await expect(name).toHaveValue("Layout Fest, renamed");

  // On a phone the question stands over the menu's sheet, with the page behind it covered.
  await openFromMenu(page, "Quests");
  await expect(asking).toBeVisible();
  await asking.getByRole("button", { name: "Cancel" }).click();
  await closeMenu(page);
  await expect(page).toHaveURL(/\/details$/);
  await expect(name).toHaveValue("Layout Fest, renamed");

  await page.goBack();
  await asking.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${at}$`));
  await expectSameDocument(page, "after leaving without saving");
  await goToDetails(page);
  await expect(name).toHaveValue("Layout Fest");
});

/** The event's own details, by the menu. */
async function goToDetails(page: Page): Promise<void> {
  await openFromMenu(page, "Details");
  await expect(page).toHaveURL(/\/details$/);
  await expect(page.getByLabel("Name in English", { exact: true })).toBeVisible();
}

test("a page of players names Questify without the dashboard, and still shows the logo", async ({
  page,
}) => {
  await freshAddress(page);
  await page.goto("/en/contact");
  const bar = page.getByRole("banner");
  await expect(bar.getByRole("img", { name: "Questify" })).toBeVisible();
  await expect(bar).not.toContainText("Dashboard");
  await expect(bar.getByRole("link", { name: "Questify", exact: true })).toBeVisible();
  expect(await readBrokenImages(page)).toEqual([]);
});
