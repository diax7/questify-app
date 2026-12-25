import { expect, test, type Page, type Route } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { CONTROL_PORT, WEB_ORIGIN } from "#e2e/paths.ts";

const WEB = WEB_ORIGIN;
const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The feature layers (T-711, FR-1826, FR-1827), desktop and phone, English and Arabic: the platform switches a feature
 * off and the owner no longer sees its switch; Questify sets it On for one organizer in the console and the switch comes
 * back; an override Off takes it away and the server refuses the owner's switch-on; the owner's own switch is saved at once
 * and can be taken back; a feature with more to set names the page where that is done; an add-on Questify has not opened says so in its row, whose Ask Questify records a request that
 * the console lists and Allow unlocks (T-711b). The platform settings are shared by every spec, so each test puts
 * back what it changed.
 */
async function asAdmin(
  page: Page,
  project: string,
): Promise<{ organizerId: string; eventId: string }> {
  await openBuilder(page, project);
  const parts = new URL(page.url()).pathname.split("/");
  const ids = { organizerId: parts[3] ?? "", eventId: parts[5] ?? "" };
  expect(
    (await page.request.post(`${CONTROL}/make-admin`, { data: { eventId: ids.eventId } })).status(),
  ).toBe(204);
  await resetPlatform(page);
  return ids;
}

/** Puts the platform's Maps and Shop switches back to the app's own, whatever an earlier run left. */
async function resetPlatform(page: Page): Promise<void> {
  for (const feature of ["maps", "shop"]) {
    const answer = await page.request.delete(`/v1/admin/switches/features/${feature}`, {
      headers: { origin: WEB },
    });
    expect(answer.status()).toBe(204);
  }
}

async function platformOff(page: Page, feature: string): Promise<void> {
  const answer = await page.request.put(`/v1/admin/switches/features/${feature}`, {
    data: { enabled: false, message: null },
    headers: { origin: WEB },
  });
  expect(answer.status()).toBe(204);
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** One feature's row on an organizer's page in the console. */
const overrideRow = (page: Page, choice: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("combobox", { name: choice }) });

/** What the page says when something is done. */
const said = (page: Page, words: RegExp) => page.getByRole("status").filter({ hasText: words });

test("in English the console's override brings a platform-off feature back for one organizer, and Off takes one away", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const { organizerId, eventId } = await asAdmin(page, info.project.name);
  const features = `/en/organizers/${organizerId}/events/${eventId}/features`;
  const consolePage = `/en/console/organizers/${organizerId}?tab=features`;
  const maps = page.getByRole("checkbox", { name: "Show maps in the event" });
  const shop = page.getByRole("checkbox", { name: "Show the shop in the event" });

  await platformOff(page, "maps");
  await page.goto(features);
  await expect(shop).toBeVisible();
  await expect(maps).toHaveCount(0);

  await page.goto(consolePage);
  const mapsRow = overrideRow(page, "Maps for this organizer");
  await expect(mapsRow).toContainText("Off for everyone");
  await mapsRow.getByLabel("Maps for this organizer").selectOption("on");
  await expect(said(page, /Maps.?: .?On for this organizer/)).toBeVisible();
  await expect(mapsRow).toContainText("Override: on");

  await page.goto(features);
  await expect(maps).toBeVisible();

  await page.goto(consolePage);
  // Taking a feature from this organizer's players asks once, and Cancel leaves it as it was.
  const shopRow = overrideRow(page, "Shop for this organizer");
  const shopChoice = shopRow.getByLabel("Shop for this organizer");
  const asked = page.getByRole("alertdialog", { name: /^Switch off Shop for .+\?$/ });
  await shopChoice.selectOption("off");
  await asked.getByRole("button", { name: "Cancel" }).click();
  await expect(shopChoice).toHaveValue("platform");
  await shopChoice.selectOption("off");
  await asked.getByRole("button", { name: "Switch off", exact: true }).click();
  await expect(shopRow).toContainText("Override: off");
  await page.goto(features);
  await expect(maps).toBeVisible();
  await expect(shop).toHaveCount(0);

  const refused = await page.request.put(
    `/v1/organizers/${organizerId}/events/${eventId}/features/shop`,
    { data: { enabled: true }, headers: { origin: WEB } },
  );
  expect(refused.status()).toBe(403);
  expect(((await refused.json()) as { code: string }).code).toBe("feature_not_allowed");

  await page.goto(consolePage);
  await shopChoice.selectOption("platform");
  await expect(shopRow).not.toContainText("Override: off");
  // Maps are off for everyone, so without the override this organizer's players lose them: that asks too.
  await mapsRow.getByLabel("Maps for this organizer").selectOption("platform");
  await page
    .getByRole("alertdialog", { name: /^Switch off Maps for .+\?$/ })
    .getByRole("button", { name: "Switch off", exact: true })
    .click();
  await expect(mapsRow).not.toContainText("Override: on");
  await resetPlatform(page);
});

test("a chosen override stays shown until the list is read again, and its select keeps the focus", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const { organizerId } = await asAdmin(page, info.project.name);
  await page.goto(`/en/console/organizers/${organizerId}?tab=features`);
  const row = overrideRow(page, "Maps for this organizer");
  const maps = row.getByLabel("Maps for this organizer");
  await expect(maps).toHaveValue("platform");

  // The read that follows the save is held until the test lets it through.
  const held: Route[] = [];
  await page.route(`**/v1/admin/organizers/${organizerId}/features`, (route) => {
    held.push(route);
  });
  await maps.focus();
  await maps.selectOption("on");
  await expect.poll(() => held.length).toBe(1);
  await expect(maps).toHaveValue("on");
  await expect(row).not.toContainText("Override: on");
  await held[0]?.continue();
  await expect(row).toContainText("Override: on");
  await expect(maps).toHaveValue("on");
  await expect(maps).toBeEnabled();
  await expect(maps).toBeFocused();

  await page.unroute(`**/v1/admin/organizers/${organizerId}/features`);
  await maps.selectOption("platform");
  await expect(row).not.toContainText("Override: on");
  await resetPlatform(page);
});

test("a failed save puts the select back, says so, and returns focus to the select", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const { organizerId } = await asAdmin(page, info.project.name);
  await page.goto(`/en/console/organizers/${organizerId}?tab=features`);
  const maps = page.getByRole("combobox", { name: "Maps for this organizer" });
  await expect(maps).toHaveValue("platform");

  await page.route(`**/v1/admin/organizers/${organizerId}/features/maps`, (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: "{}" }),
  );
  await maps.focus();
  await maps.selectOption("on");
  await expect(page.getByRole("alert").filter({ hasText: "No answer came." })).toBeVisible();
  await expect(maps).toHaveValue("platform");
  await expect(maps).toBeEnabled();
  await expect(maps).toBeFocused();
  await expect(said(page, /On for this organizer/)).toHaveCount(0);
  await page.unroute(`**/v1/admin/organizers/${organizerId}/features/maps`);
});

test("the owner's switch is saved as it is pressed, and its message can take it back", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const { organizerId, eventId } = await asAdmin(page, info.project.name);
  await page.goto(`/en/organizers/${organizerId}/events/${eventId}/features`);
  const shop = page.getByRole("checkbox", { name: "Show the shop in the event" });
  await expect(shop).toBeChecked();

  // The page reads the features again after each change. The read that knows only "off" answers after it was taken back.
  const reads: (() => Promise<void>)[] = [];
  const address = `**/events/${eventId}/features`;
  await page.route(address, async (route) => {
    const answer = await route.fetch();
    reads.push(() => route.fulfill({ response: answer }));
  });
  await shop.uncheck();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect.poll(() => reads.length).toBe(1);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(shop).toBeChecked();
  await expect(shop).toHaveAttribute("aria-busy", "false");
  await reads[0]?.();
  await expect.poll(() => reads.length).toBe(2);
  expect(await shop.isChecked(), "an answer from before the undo changes nothing").toBe(true);
  await reads[1]?.();
  await page.unroute(address);
  await expect(shop).toBeChecked();

  await shop.uncheck();
  await expect(shop).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(shop).not.toBeChecked();
  await shop.check();
  await expect(shop).toHaveAttribute("aria-busy", "false");
});

test("in English a feature with more to set names its place, also while it is off where it can be prepared", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const { organizerId, eventId } = await asAdmin(page, info.project.name);
  const event = `/en/organizers/${organizerId}/events/${eventId}`;
  await page.goto(`${event}/features`);
  const placed = (name: string) => page.getByRole("main").getByRole("link", { name, exact: true });
  for (const [name, path] of [
    ["Schedule", "boosts"],
    ["Goals", "community"],
    ["Rewards", "rewards"],
    ["Quests", "quests"],
    ["Pins", "maps"],
    ["Sessions", "sessions"],
  ] as const) {
    await expect(placed(name)).toHaveAttribute("href", `${event}/${path}`);
  }

  // Off, the agenda can still be filled; double points take nothing until they are on again.
  const agenda = page.getByRole("checkbox", { name: "Show the agenda in the event" });
  const double = page.getByRole("checkbox", { name: "Run double points in the event" });
  for (const feature of [agenda, double]) {
    await feature.uncheck();
    await expect(feature).toHaveAttribute("aria-busy", "false");
  }
  await expect(placed("Schedule")).toHaveCount(0);
  await placed("Sessions").click();
  await expect(page).toHaveURL(/\/sessions$/);
  await expect(page.getByRole("heading", { name: "Agenda", level: 1 })).toBeVisible();
});

test("in English the owner asks Questify for a locked add-on, the console allows it, and the add-on works", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const { organizerId, eventId } = await asAdmin(page, info.project.name);
  await page.goto(`/en/organizers/${organizerId}/events/${eventId}/features`);
  const screen = page.getByRole("listitem").filter({ hasText: "Big screen" });
  const ask = page.getByRole("button", { name: "Ask Questify: Big screen" });
  await expect(screen).toContainText("Not included yet");
  await expect(page.getByRole("checkbox", { name: "Big screen" })).toHaveCount(0);
  const more = await openMore(page, "Big screen");
  await expect(more.getByRole("menuitem", { name: "Contact us" })).toHaveAttribute(
    "href",
    "/en/contact",
  );
  await page.keyboard.press("Escape");

  const switchOn = await page.request.put(
    `/v1/organizers/${organizerId}/events/${eventId}/features/bigScreen`,
    { data: { enabled: true }, headers: { origin: WEB } },
  );
  expect(switchOn.status()).toBe(404);

  await ask.click();
  await expect(page.getByText("Request sent", { exact: true })).toBeVisible();
  await expect(screen).toContainText("Waiting for Questify");
  await expect(ask).toHaveCount(0);

  await page.goto("/en/console/activation?view=addons");
  const asked = page
    .getByRole("listitem")
    .filter({ has: page.locator(`a[href$="/console/events/${eventId}"]`) });
  await expect(asked).toHaveCount(1);
  await expect(asked).toContainText("Big screen");
  await asked.getByRole("button", { name: /^Allow: / }).click();
  await expect(page.getByText(/^Add-on allowed for /)).toBeVisible();
  await expect(asked).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  // Open now, its row names what stands on its page.
  await page.goto(`/en/organizers/${organizerId}/events/${eventId}/features`);
  await expect(screen.getByRole("link", { name: "Scenes", exact: true })).toHaveAttribute(
    "href",
    /\/big-screen$/,
  );
  await expect(screen).not.toContainText("Waiting for Questify");
});

test("in Arabic the overrides and the locked add-on mirror, name every feature, and do not scroll sideways", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const { organizerId, eventId } = await asAdmin(page, info.project.name);
  await page.goto(`/ar/console/organizers/${organizerId}?tab=features`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const mapsRow = overrideRow(page, "الخرائط لهذه الجهة");
  await expect(mapsRow).toContainText("تعمل للجميع");
  await expect(mapsRow.getByLabel("الخرائط لهذه الجهة")).toHaveValue("platform");
  await expect(page.getByRole("combobox", { name: /لهذه الجهة$/ })).toHaveCount(16);
  await expectNoSidewaysScroll(page);

  await page.goto(`/ar/organizers/${organizerId}/events/${eventId}/features`);
  for (const group of ["المهام", "المنافسة", "صفحات التطبيق", "الإضافات"]) {
    await expect(page.getByRole("region", { name: group, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("listitem").filter({ hasText: "الشاشة الكبيرة" })).toContainText(
    "غير متاحة لك بعد",
  );
  await expect(
    page.getByRole("button", { name: "طلبها من Questify: الشاشة الكبيرة" }),
  ).toBeVisible();
  await expectNoSidewaysScroll(page);
});
