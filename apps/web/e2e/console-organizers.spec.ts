import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore, openPageMenu } from "#e2e/nav.ts";
import { CONTROL_PORT, WEB_ORIGIN } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;
const REASON = "Prize desk reported for fraud";
const WEB = WEB_ORIGIN;

/**
 * The console's organizers, suspension and support access (T-701) with its read-only view (T-712), desktop and phone,
 * English and Arabic. Two organizers: the admin's own (its owner is made a platform admin) and another one, built in a
 * second browser, whose owner sees the suspension and its reason but never the support access.
 */

/** The organizer and event ids of the builder page a run just opened (`…/organizers/{id}/events/{id}/quests`). */
function idsOf(page: Page): { organizerId: string; eventId: string } {
  const parts = new URL(page.url()).pathname.split("/");
  return { organizerId: parts[3] ?? "", eventId: parts[5] ?? "" };
}

async function asAdmin(page: Page, project: string): Promise<void> {
  await openBuilder(page, project);
  const { eventId } = idsOf(page);
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
}

/** Another organizer in its own browser: its owner's page and its ids. */
async function otherOrganizer(browser: Browser, info: TestInfo) {
  const context = await browser.newContext({
    baseURL: info.project.use.baseURL ?? WEB_ORIGIN,
  });
  const page = await context.newPage();
  await openBuilder(page, info.project.name);
  return { context, page, ...idsOf(page) };
}

const supportPart = (page: Page) => page.getByRole("region", { name: "Support access" });

/** The two ways in, and the question of each: it names the event. */
const WAYS = {
  "View as the organizer": /^View .+ as the organizer\?$/,
  "Open for editing": /^Open .+ for editing\?$/,
} as const;

/** Opens the event for the admin, in one of the two ways, with the reason its dialog asks for. */
async function openAccess(page: Page, way: keyof typeof WAYS, why: string): Promise<void> {
  await supportPart(page).getByRole("button", { name: way }).click();
  const dialog = page.getByRole("dialog", { name: WAYS[way] });
  await expect(dialog).toContainText("for 15 minutes");
  await dialog.getByLabel("Why you need access").fill(why);
  await dialog.getByRole("button", { name: "Open", exact: true }).click();
}

/** Ends the admin's own access, in the menu of its line. */
async function endAccess(page: Page): Promise<void> {
  await expect(supportPart(page).getByText(/^You, until /)).toBeVisible();
  await (await openMore(page, "Support access")).getByRole("menuitem", { name: "End" }).click();
  await expect(page.getByText("Support access ended.")).toBeVisible();
  await expect(supportPart(page).getByText(/^You, until /)).toHaveCount(0);
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("an admin suspends an organizer, its owner reads the reason, and the admin reactivates it", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180_000);
  const other = await otherOrganizer(browser, info);
  await asAdmin(page, info.project.name);
  await page.goto(`/en/console/organizers/${other.organizerId}`);
  await expect(page.getByRole("heading", { name: "Najd Quests Co", level: 1 })).toBeVisible();
  // Stopping an organizer is behind the page's menu; its dialog says what happens and asks for the reason, once.
  await (await openPageMenu(page)).getByRole("menuitem", { name: "Suspend organizer" }).click();
  const dialog = page.getByRole("alertdialog", { name: /^Suspend .?Najd Quests Co.?\?$/ });
  await expect(dialog).toContainText("its team can only read until you reactivate it.");
  const suspend = dialog.getByRole("button", { name: "Suspend organizer" });
  await suspend.click();
  await expect(dialog).toContainText("10 to 300 characters.");
  const reason = dialog.getByLabel("Reason", { exact: true });
  await expect(reason).toBeFocused();
  await reason.fill(REASON);
  await suspend.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Suspended.", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Suspended since /)).toContainText(REASON);
  // The history says it in words under its day, with the reason beside it, not the stored name.
  await page.getByRole("button", { name: "History", exact: true }).click();
  const today = page.getByRole("region", { name: "Today" });
  await expect(today.getByRole("listitem").filter({ hasText: "Organizer suspended" })).toHaveCount(
    1,
  );
  await expect(today.getByTestId("history-reason").first()).toContainText(REASON);
  await expect(page.getByText("organizer.suspend", { exact: false })).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  const overview = `/en/organizers/${other.organizerId}/events/${other.eventId}`;
  await other.page.goto(overview);
  const theirs = other.page.getByRole("main");
  const said = theirs
    .getByRole("note")
    .filter({ hasText: `The Questify team suspended your organizer. Reason: ${REASON}` });
  await expect(said).toContainText("Read-only");
  await expect(said.getByRole("link", { name: "Contact us" })).toHaveAttribute(
    "href",
    "/en/contact",
  );
  // The event's state says so too, once, with its name over the menu; no page offers what the API would refuse: a form
  // is there to read.
  await expect(
    other.page.getByRole("button", { name: /^Switch event: .* Suspended$/ }),
  ).toBeVisible();
  await expect(theirs.getByRole("heading", { name: /^Needed/, level: 2 })).toBeVisible();
  await expect(theirs.getByRole("button", { name: /^Ask Questify/ })).toHaveCount(0);
  await other.page.goto(`${overview}/details`);
  await expect(theirs.getByLabel("Name in Arabic", { exact: true })).toBeDisabled();
  await other.page.goto(`${overview}/rewards?new=1`);
  const reward = other.page.getByRole("dialog", { name: "New reward" });
  await expect(reward.getByText("Read-only", { exact: true })).toBeVisible();
  await expect(reward.getByLabel("Name in Arabic", { exact: true })).toBeDisabled();
  // Home and the list say it as well. The card opens the event, whose page says why, instead of its next step.
  await other.page.goto("/en");
  const card = theirs.getByRole("article").first();
  await expect(card.getByText("Suspended", { exact: true })).toBeVisible();
  await expect(card.getByRole("link", { name: "Open the event", exact: true })).toBeVisible();
  await other.page.goto(`/en/organizers/${other.organizerId}/events`);
  const row = theirs.getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect(row.getByText("Suspended", { exact: true })).toBeVisible();
  await expect(theirs.getByRole("link", { name: "New event" })).toHaveCount(0);
  await expect(theirs.getByRole("button", { name: /^More actions/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Reactivate" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Reactivate" }).click();
  await expect(page.getByText("Reactivated.", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Suspended since /)).toHaveCount(0);
  await other.page.goto(overview);
  await expect(theirs.getByRole("button", { name: /^Ask Questify/ }).first()).toBeVisible();
  await expect(other.page.getByText("The Questify team suspended your organizer")).toHaveCount(0);
  await other.context.close();
});

test("an admin opens an event as support and lands in its dashboard; the owner sees nothing", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180_000);
  const other = await otherOrganizer(browser, info);
  await asAdmin(page, info.project.name);
  await page.goto(`/en/console/events/${other.eventId}`);
  await openAccess(page, "Open for editing", "Owner asked for help with quests");
  await expect(page).toHaveURL(
    new RegExp(`/en/organizers/${other.organizerId}/events/${other.eventId}$`),
  );
  await expect(page.getByText("You are in this event as Questify support until")).toBeVisible();
  await expectNoSidewaysScroll(page);

  await other.page.goto(`/en/organizers/${other.organizerId}/events/${other.eventId}`);
  await expect(other.page.getByText("as Questify support")).toHaveCount(0);

  await page.goto(`/en/console/events/${other.eventId}`);
  await expect(supportPart(page)).toContainText("Can change");
  await endAccess(page);
  await other.context.close();
});

test("in Arabic the organizers list reads right to left and finds an organizer by name", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/organizers");
  await expect(page.getByRole("heading", { name: "الجهات المنظِّمة", level: 1 })).toBeVisible();
  const main = page.getByRole("main");
  await main.getByRole("searchbox", { name: "الاسم أو الرابط أو بريد المالك" }).fill("Najd Quests");
  await main.getByRole("button", { name: "بحث", exact: true }).click();
  await expect(page.getByRole("link", { name: "Najd Quests Co" }).first()).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectNoSidewaysScroll(page);
});

test("a person who is not an admin gets nothing from the console's organizers", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  expect((await page.request.get("/v1/admin/organizers")).status()).toBe(404);
  const { eventId } = idsOf(page);
  // Without the dashboard's Origin the write stops at the cross-site check (403); either way nothing opens.
  const opened = await page.request.post(`/v1/admin/events/${eventId}/support`, {
    data: { kind: "view", reason: REASON },
  });
  expect([403, 404]).toContain(opened.status());
});

test("an admin views an event as the organizer: read-only banner, writes refused, the end said", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180_000);
  const other = await otherOrganizer(browser, info);
  await asAdmin(page, info.project.name);
  await page.goto(`/en/console/events/${other.eventId}`);
  await openAccess(page, "View as the organizer", "Owner asked why the board looks wrong");
  const dashboard = `/organizers/${other.organizerId}/events/${other.eventId}`;
  await expect(page).toHaveURL(new RegExp(`/en${dashboard}$`));
  await expect(
    page.getByText("You are viewing this event as Questify support, read-only, until"),
  ).toBeVisible();
  await expectNoSidewaysScroll(page);

  const save = await page.request.put(`/v1${dashboard}/terms`, {
    data: {},
    headers: { origin: WEB },
  });
  expect(save.status()).toBe(403);
  expect(await save.json()).toMatchObject({
    code: "support_view_only",
    message: { en: "This is a read-only support view. Nothing was changed." },
  });

  await page.goto(`/ar${dashboard}`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByText("للقراءة فقط، حتى", { exact: false })).toBeVisible();
  await expectNoSidewaysScroll(page);

  await other.page.goto(`/en${dashboard}`);
  await expect(other.page.getByText("as Questify support")).toHaveCount(0);

  await page.goto(`/en/console/events/${other.eventId}`);
  await expect(supportPart(page)).toContainText("View only");
  await endAccess(page);
  await page.goto(`/en${dashboard}`);
  await expect(page.getByText("This support view has ended")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to the Questify console" })).toBeVisible();
  await other.context.close();
});
