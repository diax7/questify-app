import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { control } from "#e2e/layout-fill.ts";
import {
  closeMenu,
  lineNamed,
  menuLink,
  menuOf,
  openAccount,
  openFromMenu,
  openMenu,
  openTab,
  tabNamed,
} from "#e2e/nav.ts";
import { send } from "#e2e/new-event.ts";
import {
  expectSameDocument,
  expectSameShell,
  markDocument,
  markShell,
} from "#e2e/same-document.ts";

/**
 * The console's menu (finish program, console-public audit section 3b): six groups of which the open page's stands open,
 * what waits beside each link, a search that also finds an organizer, an event's code and a player, and a top bar at
 * night, so nobody takes the console for the dashboard.
 */
const GROUPS = {
  en: ["Today", "Organizers", "Players and safety", "Player app", "Texts and legal", "System"],
  ar: ["اليوم", "الجهات المنظِّمة", "اللاعبون والسلامة", "تطبيق اللاعبين", "النصوص والوثائق", "النظام"],
};

/** A platform admin who is also the owner of a draft event that asks Questify to open it; on the console's first page. */
async function openConsole(page: Page, info: TestInfo): Promise<{ eventId: string; code: string }> {
  await openBuilder(page, info.project.name);
  const [, organizerId = "", eventId = ""] =
    /organizers\/([^/]+)\/events\/([^/]+)/.exec(page.url()) ?? [];
  const base = `/v1/organizers/${organizerId}/events/${eventId}`;
  await send(page, "POST", `${base}/activation`, {});
  await control(page, "/make-admin", { eventId });
  const read = await page.request.get(base);
  const { event } = (await read.json()) as { event: { joinCode: string } };
  await page.goto("/en/console");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  return { eventId, code: event.joinCode };
}

const group = (page: Page, name: string) =>
  menuOf(page).getByRole("button", { name: lineNamed(name) });

const barColour = (page: Page): Promise<string> =>
  page.getByRole("banner").evaluate((bar) => getComputedStyle(bar).backgroundColor);

test("the console's menu shows six groups with what waits, the open page's group open, under a night bar", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await openConsole(page, info);
  const night = await barColour(page);
  await expect(page.getByRole("banner")).toContainText("Console");

  await openMenu(page);
  for (const name of GROUPS.en) {
    await expect(group(page, name), name).toHaveAttribute("aria-expanded", `${name === "Today"}`);
  }
  await expect(await menuLink(page, "Activation requests")).toContainText(/\(waiting: \d+\)/);
  // Folded, the group says how much waits inside it.
  await group(page, "Today").click();
  await expect(group(page, "Today")).toHaveAttribute("aria-expanded", "false");
  await expect(group(page, "Today")).toContainText(/\(waiting: \d+\)/);
  await closeMenu(page);

  // A page and its tab change in place, each lighting the same link; the tab stands in the address.
  await markDocument(page);
  await markShell(page);
  await openFromMenu(page, "Activation requests");
  await expect(page).toHaveURL(/\/en\/console\/activation$/);
  await openTab(page, "Add-ons");
  await expect(page).toHaveURL(/\/en\/console\/activation\?view=addons$/);
  await expect(tabNamed(page, "Add-ons")).toHaveAttribute("aria-current", "page");
  await expectSameDocument(page, "after the tab");
  await expectSameShell(page, "after the tab");
  await expect(await menuLink(page, "Activation requests")).toHaveAttribute("aria-current", "page");
  await closeMenu(page);

  // The other language changes the page's words and direction in place, and keeps the open tab.
  const mine = await openAccount(page);
  await expect(mine.getByRole("menuitem", { name: "New organizer" })).toHaveCount(0);
  await mine.getByRole("menuitem", { name: "Switch to العربية" }).click();
  await expect(page).toHaveURL(/\/ar\/console\/activation\?view=addons$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("banner")).toContainText("الإدارة");
  await expectSameDocument(page, "after the language switch");
  await openMenu(page);
  for (const name of GROUPS.ar) {
    await expect(group(page, name), name).toBeVisible();
  }
  await closeMenu(page);

  await page.goto("/ar");
  await expect(page.getByRole("banner")).toBeVisible();
  expect(await barColour(page), "the dashboard's bar is another colour").not.toBe(night);
});

test("the console's search opens a page, an event by its code, an organizer by name and a player by username", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const { eventId, code } = await openConsole(page, info);
  const username = `find_${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  await control(page, "/players", { eventId, usernames: [username] });
  const search = page.getByRole("searchbox", { name: "Page, organizer, code" });
  await markDocument(page);

  // A page, by a word that is not in its name.
  await openMenu(page);
  await search.fill("fraud");
  await expect(menuOf(page).getByRole("link")).toHaveCount(1);
  await search.press("Enter");
  await expect(page).toHaveURL(/\/en\/console\/flags$/);

  // An event's join code opens the event at once.
  await openMenu(page);
  await search.fill(code.toLowerCase());
  await menuOf(page).getByRole("button", { name: "Find organizer or event" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/console/events/${eventId}$`));

  // Part of an organizer's name brings the organizers that hold it, to choose from.
  await openMenu(page);
  await search.fill("najd quests");
  await menuOf(page).getByRole("button", { name: "Find organizer or event" }).click();
  await menuOf(page).getByRole("link", { name: "Najd Quests Co" }).first().click();
  await expect(page).toHaveURL(/\/en\/console\/organizers\/[0-9a-f-]{36}$/);

  // A player is asked for on the Players page, and what was typed never stands in an address.
  await openMenu(page);
  await search.fill(`@${username}`);
  await menuOf(page).getByRole("button", { name: "Find player" }).click();
  await expect(page).toHaveURL(/\/en\/console\/players$/);
  await expect(page.locator("main").getByText(username).first()).toBeVisible();
  await expectSameDocument(page, "after four searches");
});

test("where the console's menu is a sheet, its search is a button beside the account and opens ready to type in", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  await openConsole(page, info);
  const button = page.getByRole("banner").getByRole("button", { name: "Search", exact: true });
  if (info.project.name !== "phone") {
    await expect(button).toBeHidden();
    return;
  }
  const area = await button.boundingBox();
  expect(Math.min(area?.width ?? 0, area?.height ?? 0)).toBeGreaterThanOrEqual(44);
  await button.click();
  const search = page.getByRole("searchbox", { name: "Page, organizer, code" });
  await expect(search).toBeFocused();
  await page.keyboard.type("fraud");
  await expect(menuOf(page).getByRole("link")).toHaveCount(1);
  // The first Escape empties the search, the next closes the sheet, and the button has the focus again.
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(search).toBeHidden();
  await expect(button).toBeFocused();
});
