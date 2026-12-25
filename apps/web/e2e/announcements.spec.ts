import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { eventOf, send } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/** The Announcements page (FR-1107, FR-1108): one list, what is still to go out first, and one drawer to write in. */
const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

const said = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("brings more than 30 schedules in one list and cancels the nearest and the last, in English and RTL", async ({
  page,
  request,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const { organizerId, eventId } = eventOf(page);
  const announcements = page
    .url()
    .replace(/\/quests$/, "/announcements")
    .replace("/ar/", "/en/");
  const changed = await request.post(`${CONTROL}/invitation-event`, {
    data: { eventId, days: 60 },
  });
  expect(changed.status()).toBe(204);
  for (let day = 2; day <= 32; day += 1) {
    await send(page, "POST", `/v1/organizers/${organizerId}/events/${eventId}/announcements`, {
      titleAr: "إعلان مجدول",
      titleEn: `Schedule ${day}`,
      bodyAr: "في القاعة",
      bodyEn: "In the hall",
      sendAt: new Date(Date.now() + day * 86_400_000).toISOString(),
    });
  }
  await page.goto(announcements);
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows).toHaveCount(30);
  await expect(rows.first()).toContainText("Schedule 2");
  await page.getByRole("button", { name: "More", exact: true }).click();
  await expect(rows).toHaveCount(31);
  await expect(rows.last()).toContainText("Schedule 32");
  await expect(rows.last().getByRole("link")).toBeFocused();

  // The last of them, from its row's menu: it asks first, and what was called off stays in the list as such.
  const asked = page.getByRole("alertdialog", { name: "Cancel the announcement?" });
  const cancel = async (title: string) => {
    const menu = await openMore(page, title);
    await menu.getByRole("menuitem", { name: "Cancel announcement" }).click();
    await expect(asked).toContainText(title);
    await asked.getByRole("button", { name: "Cancel announcement" }).click();
    await expect(said(page, "The announcement is cancelled.")).toBeVisible();
  };
  await cancel("Schedule 32");
  await expect(rows.filter({ hasText: "Schedule 32" })).toContainText("Cancelled");
  const filter = page.getByRole("group", { name: "Filter" });
  await filter.getByRole("button", { name: /^Scheduled/ }).click();
  await expect(rows).toHaveCount(30);
  await cancel("Schedule 2");
  await expect(rows).toHaveCount(29);
  await expect(rows.first()).toContainText("Schedule 3");

  await page.goto(announcements.replace("/en/", "/ar/"));
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1, name: "الإعلانات" })).toBeVisible();
  await expect(rows.first()).toContainText("إعلان مجدول");
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});

test("shows an announcement as a phone will, schedules it in the event's zone, cancels it, and sends one now", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const { eventId } = eventOf(page);
  const announcements = page
    .url()
    .replace(/\/quests$/, "/announcements")
    .replace("/ar/", "/en/");
  const moved = await request.post(`${CONTROL}/event-status`, {
    data: { eventId, status: "live" },
  });
  expect(moved.status()).toBe(204);
  await page.goto(announcements);
  await expect(page.getByRole("heading", { level: 1, name: "Announcements" })).toBeVisible();
  await expect(page.getByText("No announcements yet")).toBeVisible();
  const announce = page
    .getByRole("main")
    .getByRole("button", { name: "Announce", exact: true })
    .first();
  await announce.click();
  const drawer = page.getByRole("dialog", { name: "New announcement" });
  // Nobody could receive it now, so only a time can be chosen; an empty form says what is missing when it is sent.
  await expect(drawer.getByRole("radio", { name: "Now" })).toBeDisabled();
  await drawer.getByRole("button", { name: "Schedule the announcement" }).click();
  await expect(drawer.getByText("Write it in Arabic or English.")).toHaveCount(2);
  await expect(drawer.getByText("Choose a time.")).toBeVisible();
  await expect(drawer.getByLabel("Title in English")).toBeFocused();
  await drawer.getByLabel("Title in English").fill("Lunch is ready");
  await drawer.getByLabel("Text in English").fill("example.com");
  await drawer.getByLabel("Title in Arabic").fill("الغداء جاهز");
  await expect(drawer.getByText(/Links, email addresses/)).toBeVisible();
  await drawer.getByLabel("Text in English").fill("Lunch in the hall");
  await expect(drawer.getByText(/Links, email addresses/)).toHaveCount(0);
  await drawer.getByLabel("Text in Arabic").fill("الغداء في القاعة");
  // Both languages as they arrive on a phone. How it reaches people is not chosen.
  const phones = drawer.getByRole("region", { name: "Preview" });
  await expect(phones).toContainText("Lunch in the hall");
  await expect(phones).toContainText("الغداء في القاعة");
  await expect(drawer.getByRole("combobox")).toHaveCount(0);
  // Three hours ahead of UTC is Riyadh's clock, then ten minutes.
  const local = new Date(Date.now() + 3 * 60 * 60_000 + 10 * 60_000).toISOString().slice(0, 16);
  await drawer.getByLabel("Send at").fill(local);
  await drawer.getByRole("button", { name: "Schedule the announcement" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("It will be sent");
  await confirm.getByRole("button", { name: "Schedule the announcement" }).click();
  await expect(said(page, "The announcement is scheduled.")).toBeVisible();
  await expect(drawer).toHaveCount(0);
  const lunch = page.getByRole("listitem").filter({ hasText: "Lunch is ready" });
  await expect(lunch).toContainText("Scheduled");

  // Its name opens it in full, and there it can be called off.
  await lunch.getByRole("link", { name: "Lunch is ready" }).click();
  const opened = page.getByRole("dialog", { name: "Lunch is ready" });
  await expect(opened).toContainText("الغداء في القاعة");
  await opened.getByRole("button", { name: "Cancel announcement" }).click();
  await confirm.getByRole("button", { name: "Cancel announcement" }).click();
  await expect(said(page, "The announcement is cancelled.")).toBeVisible();
  await expect(opened).toHaveCount(0);
  await expect(lunch).toContainText("Cancelled");

  const player = await request.post(`${CONTROL}/player-token`, {
    data: { eventId, usernames: [`announce_${info.project.name}_${Date.now()}`] },
  });
  expect(player.status()).toBe(200);
  await announce.click();
  await expect(drawer.getByRole("radio", { name: "Now" })).toBeChecked();
  await expect(drawer.getByText("Reaches 1 of your players.")).toBeVisible();
  await drawer.getByLabel("Title in English").fill("Lunch now");
  await drawer.getByLabel("Text in English").fill("The hall");
  await drawer.getByLabel("Title in Arabic").fill("الغداء الآن");
  await drawer.getByLabel("Text in Arabic").fill("القاعة");
  await drawer.getByRole("button", { name: "Send the announcement" }).click();
  await expect(confirm).toContainText("It will reach 1");
  await confirm.getByRole("button", { name: "Send the announcement" }).click();
  await expect(said(page, "The announcement is on its way.")).toBeVisible();
  // It goes out with the server's next round, and the list is read again every 15 seconds.
  await expect(page.getByRole("listitem").filter({ hasText: "Lunch now" })).toContainText("Sent", {
    timeout: 40_000,
  });

  await page.goto(announcements.replace("/en/", "/ar/"));
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1, name: "الإعلانات" })).toBeVisible();
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});
