import { expect, type Locator, type Page } from "@playwright/test";

/** A press before the page can hear it does nothing, so it is tried again; a name that is not there says so in time. */
const TRIES = { timeout: 30_000 };

/** The phone's Menu button, which opens the menu and closes it. Never in sight on a desktop. */
export const menuButton = (page: Page): Locator =>
  page.getByRole("button", { name: /^(Menu|القائمة)$/ });

/**
 * Opens the menu when it is closed. On a phone the menu waits behind the Menu button (ADR-364): in the top bar, or in the
 * live event's bar at the bottom. On a desktop it is always shown and this does nothing. It clicks again until the menu
 * says it is open, since a click before the page hydrates does nothing.
 */
export async function openMenu(page: Page): Promise<void> {
  const menu = menuButton(page);
  if (!(await menu.isVisible())) {
    return;
  }
  await expect(async () => {
    if ((await menu.getAttribute("aria-expanded")) !== "true") {
      await menu.click();
    }
    await expect(menu).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass(TRIES);
}

/** Closes the sheet a page opens with (the live phone, over Design): the menu waits under it. */
export async function closeSheet(page: Page): Promise<void> {
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
}

/** Closes the phone's sheet again with Escape. On a desktop this does nothing. */
export async function closeMenu(page: Page): Promise<void> {
  const menu = menuButton(page);
  if ((await menu.isVisible()) && (await menu.getAttribute("aria-expanded")) === "true") {
    await page.keyboard.press("Escape");
    await expect(menu).toHaveAttribute("aria-expanded", "false");
  }
}

/** The menu itself, the dashboard's and the console's. */
export const menuOf = (page: Page): Locator => page.locator("nav#shell-navigation");

/** A text as it stands, inside a pattern. */
const plain = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The name of a menu line or a tab: its own words, and what waits behind it when something does ("(waiting: 3)"). */
export const lineNamed = (name: string): RegExp =>
  new RegExp(`^${plain(name)}(\\s*\\d+\\+?)?(\\s*\\([^)]*\\))?$`);

/** A link of the menu, in sight: the phone's sheet is opened first, and the group that holds the link when it is folded. */
export async function menuLink(page: Page, name: string): Promise<Locator> {
  await openMenu(page);
  const named = { name: lineNamed(name), includeHidden: true };
  const link = menuOf(page).getByRole("link", named);
  const group = menuOf(page).locator("div", { has: page.getByRole("link", named) });
  await expect(async () => {
    if (!(await link.isVisible())) {
      await group.getByRole("button").click();
    }
    await expect(link).toBeVisible({ timeout: 1000 });
  }).toPass(TRIES);
  return link;
}

/** Opens a page by its link in the menu. */
export async function openFromMenu(page: Page, name: string): Promise<void> {
  await (await menuLink(page, name)).click();
}

/** A tab over the page's title: a sister page of the open one. */
export const tabNamed = (page: Page, name: string): Locator =>
  page.locator("main nav").getByRole("link", { name: lineNamed(name) });

/** Opens a sister page of the open one by its tab. */
export async function openTab(page: Page, name: string): Promise<void> {
  await tabNamed(page, name).click();
}

/** The filters over the page's list: a row of chips, or on a phone one choice when they are more than three. */
const filtersOf = (page: Page, name: string) => ({
  chip: page.getByRole("main").getByRole("button", { name: lineNamed(name) }),
  choice: page.getByRole("main").getByRole("button", { name: /^(Filter|تصفية): / }),
});

/** Narrows the page's list to one filter. */
export async function pickFilter(page: Page, name: string): Promise<void> {
  const { chip, choice } = filtersOf(page, name);
  await expect(chip.or(choice)).toBeVisible();
  if (await chip.isVisible()) {
    await chip.click();
    return;
  }
  const line = page.getByRole("menuitemradio", { name: lineNamed(name) });
  await expect(async () => {
    if (!(await line.isVisible())) {
      await choice.click();
    }
    await expect(line).toBeVisible({ timeout: 1000 });
  }).toPass(TRIES);
  await line.click();
}

/** This filter is the one that is on. */
export async function expectFilter(page: Page, name: string): Promise<void> {
  const { chip, choice } = filtersOf(page, name);
  await expect(chip.or(choice)).toBeVisible();
  if (await chip.isVisible()) {
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    return;
  }
  await expect(choice).toHaveAccessibleName(new RegExp(`: ${plain(name)}(\\s*\\d+)?$`));
}

/** The open event in the top bar of a window without the menu's column: its name and state, as a button that switches. */
export const eventInBar = (page: Page): Locator =>
  page.getByRole("banner").getByRole("button", { name: /^(Switch event|تبديل الفعالية): / });

/** Opens the menu of the signed-in person, at the end of the top bar: My account, the team, the other language, Sign out. */
export async function openAccount(page: Page): Promise<Locator> {
  const name = /^(Account|الحساب)$/;
  const menu = page.getByRole("menu", { name });
  await expect(async () => {
    if (!(await menu.isVisible())) {
      await page.getByRole("banner").getByRole("button", { name }).click();
    }
    await expect(menu).toBeVisible({ timeout: 1000 });
  }).toPass(TRIES);
  return menu;
}

const MORE = "(More actions|إجراءات أخرى)";

/** The menu behind a "⋯" button, opened: that of the row or the page with this name, or the only one on the page. */
export async function openMore(page: Page, about?: string): Promise<Locator> {
  const name =
    about === undefined ? new RegExp(`^${MORE}`) : new RegExp(`^${MORE}: ${plain(about)}$`);
  const menu = page.getByRole("menu", { name });
  await expect(async () => {
    if (!(await menu.isVisible())) {
      await page.getByRole("main").getByRole("button", { name }).click();
    }
    await expect(menu).toBeVisible({ timeout: 1000 });
  }).toPass(TRIES);
  return menu;
}

/** The menu of the page itself, behind the "⋯" beside its title, opened. */
export async function openPageMenu(page: Page): Promise<Locator> {
  const main = page.getByRole("main");
  const title = main.getByRole("heading", { level: 1 });
  // Until the page itself is there, another title may stand in its place: the button that bears this one's name is waited for.
  let name = "";
  await expect(async () => {
    name = (await title.innerText({ timeout: 1000 })).trim();
    const about = new RegExp(`^${MORE}: ${plain(name)}$`);
    await expect(main.getByRole("button", { name: about })).toBeVisible({ timeout: 1000 });
  }).toPass(TRIES);
  return openMore(page, name);
}

const OUTSIDE_THE_DIALOG = "header a, header button, nav a, nav button, a[href='#main']";

/**
 * Proves an open modal dialog shuts out the rest of the page: tabbing forward and back never leaves it, and no link or
 * button of the top bar, the navigation or the skip link can take focus.
 */
export async function expectModal(page: Page, dialog: Locator): Promise<void> {
  const steps = ["Tab", "Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"];
  for (const key of steps) {
    await page.keyboard.press(key);
    const inside = await dialog.evaluate(
      (element) =>
        document.activeElement === document.body || element.contains(document.activeElement),
    );
    expect(inside, `${key} moved focus out of the dialog`).toBe(true);
  }
  const reachable = await page.evaluate((selector) => {
    const links = [...document.querySelectorAll<HTMLElement>(selector)];
    return links
      .filter((link) => {
        link.focus();
        return document.activeElement === link;
      })
      .map((link) => link.textContent.trim());
  }, OUTSIDE_THE_DIALOG);
  expect(reachable, "top bar, navigation or skip link took focus under the dialog").toEqual([]);
}
