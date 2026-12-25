import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { account, freshAddress, signIn } from "#e2e/mail.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";
import { menuLink, openFromMenu, openMore, openPageMenu, openTab } from "#e2e/nav.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * Questify invitations on the web (T-409b, FR-738, FR-739): the owner's Invitations page, the console's queue and
 * detail, and the landing page of an invitation link. The sender tick is off in the e2e API, so the parts of a
 * campaign's life that it would write (started, a recipient's link, the published counts) come from the test control.
 * One browser session holds the owner and the admin (`make-admin`), as the console specs do.
 */

/** The page's own error line (Next's route announcer is a second alert on every page). */
const alert = (page: Page): Locator => page.locator('main [role="alert"]');

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function control(page: Page, path: string, data: object = {}): Promise<unknown> {
  const response = await page.request.post(`${CONTROL}${path}`, { data });
  expect(response.status(), path).toBeLessThan(300);
  return response.status() === 204 ? undefined : response.json();
}

type Scene = Readonly<{ organizerId: string; eventId: string }>;

/**
 * A new organizer and its event, scheduled to end in 10 days (so a send time days away is allowed), the invitation
 * switch on, and the owner made an admin too.
 */
async function setUp(page: Page, project: string): Promise<Scene> {
  await openBuilder(page, project);
  const ids = /organizers\/([^/]+)\/events\/([^/]+)/.exec(new URL(page.url()).pathname);
  const scene = { organizerId: ids?.[1] ?? "", eventId: ids?.[2] ?? "" };
  await control(page, "/make-admin", { eventId: scene.eventId });
  await control(page, "/invitations-switch");
  await control(page, "/invitation-event", { eventId: scene.eventId, days: 10 });
  return scene;
}

/** The id of the event's newest request, read the way the dashboard does. */
async function newestCampaign(page: Page, scene: Scene): Promise<string> {
  const response = await page.request.get(
    `/v1/organizers/${scene.organizerId}/events/${scene.eventId}/invitation-campaigns`,
  );
  const body = (await response.json()) as { campaigns: { id: string }[] };
  return body.campaigns[0]?.id ?? "";
}

/** Opens the drawer a new request is written in. */
async function newRequest(page: Page, name: string): Promise<Locator> {
  await page.getByRole("button", { name }).first().click();
  const drawer = page.getByRole("dialog", { name });
  await expect(drawer).toBeVisible();
  return drawer;
}

/** Approves the open request in the console: its button asks once, with the cap and the time asked for. */
async function approve(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Approve request", exact: true }).click();
  const asking = page.getByRole("alertdialog", { name: /^Approve the invitations to .+\?$/ });
  await expect(asking).toContainText(/Up to 50 messages go out from .+\. The text can't change/);
  await asking.getByRole("button", { name: "Approve request", exact: true }).click();
  await expect(asking).toBeHidden();
}

/** A Riyadh wall-clock time `days` from today at `hour`, in the form a date-time field takes. */
function riyadhLocal(days: number, hour: number): string {
  const day = new Date(Date.now() + 3 * 3_600_000 + days * 86_400_000);
  return `${day.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00`;
}

/** Opens an invitation link as a stranger (no account, no cookies) and answers the page and its open calls. */
async function openLinkAsStranger(
  browser: Browser,
  address: string,
): Promise<{ page: Page; opens: () => number; close: () => Promise<void> }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  let opens = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/v1/public/invitation-open") opens += 1;
  });
  await page.goto(address);
  return { page, opens: () => opens, close: () => context.close() };
}

test("in English an owner asks, the admin approves the frozen text, the counts stay rounded and the link counts once", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(240_000);
  const scene = await setUp(page, info.project.name);
  const dashboard = `/en/organizers/${scene.organizerId}/events/${scene.eventId}/invitations`;

  // The event's menu leads to the page while the switch is on.
  await page.goto(`/en/organizers/${scene.organizerId}/events/${scene.eventId}`);
  await openFromMenu(page, "Invite");
  await openTab(page, "Questify invitations");
  await expect(page).toHaveURL(dashboard);
  await expect(page.getByRole("heading", { name: "Questify invitations", level: 1 })).toBeVisible();
  await expect(page.getByText("No invitations sent yet", { exact: true })).toBeVisible();

  // A name the SMS cannot carry is refused with the reason, and the size is checked before anything is sent.
  await control(page, "/invitation-event", { eventId: scene.eventId, nameAr: "اتصل 0501234567" });
  const asking = await newRequest(page, "New invitation");
  await expect(asking).toContainText("Agreed with you first");
  await asking.getByLabel("Number of invitations").fill("50");
  await asking.getByRole("button", { name: "Send the request" }).click();
  await expect(asking.getByRole("alert")).toContainText(
    "The event's Arabic name can't go in a text message: it looks like a phone number. Change the name, then ask again.",
  );
  await control(page, "/invitation-event", { eventId: scene.eventId, nameAr: "ملتقى نجد" });
  await asking.getByLabel("Number of invitations").fill("49");
  await asking.getByRole("button", { name: "Send the request" }).click();
  await expect(asking.getByLabel("Number of invitations")).toHaveAccessibleDescription(
    "Enter 50 to 100,000",
  );

  // The request is made: its row stands in the list, and nobody can ask for a second one beside it.
  await asking.getByLabel("Number of invitations").fill("50");
  await asking.getByLabel("City").selectOption("sa-riyadh");
  await asking.getByLabel("Technology").check();
  await asking.getByLabel("Music").check();
  await asking.getByLabel("Past events").selectOption("own");
  await asking.getByRole("button", { name: "Send the request" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Request sent." })).toHaveText(
    "Request sent. The Questify team will contact you about the price.",
  );
  await expect(asking).toBeHidden();
  const row = page.getByRole("listitem").filter({ hasText: "Riyadh, Music, Technology" });
  await expect(row).toContainText("Waiting for approval");
  await expect(row).toContainText("Invitations: 50");
  await expect(page.getByRole("button", { name: "New invitation" })).toHaveCount(0);
  await expectNoSidewaysScroll(page);
  await row.getByRole("link").click();
  const opened = page.getByRole("dialog", { name: "Riyadh, Music, Technology" });
  await expect(opened).toContainText("People who joined another of your events");
  await expectNoSidewaysScroll(page);
  const campaignId = await newestCampaign(page, scene);

  // The console lists it and opens it: the names, the exact text and the audience now.
  await page.goto("/en/console");
  await expect(await menuLink(page, "Invitations")).toHaveAccessibleName(/\(waiting: \d+\)$/);
  await openFromMenu(page, "Invitations");
  await expect(page.getByRole("heading", { name: "Invitations", level: 1 })).toBeVisible();
  await page.locator(`a[href$="/console/invitations/${campaignId}"]`).click();
  await expect(page.getByRole("heading", { name: "ملتقى نجد", level: 1 })).toBeVisible();
  await expect(page.getByTestId("detail-state")).toHaveText("Waiting for approval");
  await expect(page.getByTestId("estimate")).toHaveText(/^Match now [\d,]+$/);
  // Only a language the event has no name in has a line of its own.
  await expect(page.getByTestId("name-ar")).toHaveCount(0);
  await expect(page.getByTestId("name-en")).toHaveText("No name in this language");
  await expect(page.getByRole("heading", { name: "The text players will get" })).toBeVisible();
  await expect(page.getByTestId("message-text-ar")).toHaveText(
    /^دعوة إلى ملتقى نجد: https:\/\/\S+\/ar\/i#\S{22}\nإيقاف العروض: \S+$/,
  );
  await expect(page.getByTestId("message-text-en")).toHaveText(
    /^Invitation to ملتقى نجد: https:\/\/\S+\/en\/i#\S{22}\nStop offers: \S+$/,
  );
  await expectNoSidewaysScroll(page);

  // The owner renames the event before the admin clicks Approve: the API refuses, and the page shows the new text.
  await page.getByLabel("Send time (Riyadh time)", { exact: true }).fill(riyadhLocal(3, 23));
  await page
    .getByLabel("Note for the organizer (optional)", { exact: true })
    .fill("Agreed by phone");
  await control(page, "/invitation-event", { eventId: scene.eventId, nameAr: "ملتقى الرياض" });
  await approve(page);
  await expect(page.getByRole("alert").filter({ hasText: "The event was renamed" })).toContainText(
    "The event was renamed after you opened this page. Read the new text, then approve again.",
  );
  await expect(page.getByTestId("message-text-ar")).toContainText("دعوة إلى ملتقى الرياض: ");

  // Approved: a send time in quiet hours moved to the morning, and the text is frozen.
  await approve(page);
  const moved = page.getByRole("status").filter({ hasText: "Approved." });
  await expect(moved).toContainText("The send time moved to");
  await expect(moved).toContainText("09:00");
  await expect(moved).toContainText("to stay out of quiet hours.");
  await expect(page.getByTestId("detail-state")).toHaveText("Approved");
  await expect(page.getByTestId("approved-cap")).toHaveText("50");
  await expect(page.getByTestId("approved-from")).toContainText("09:00");
  await expect(page.getByRole("heading", { name: "The approved text" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve request", exact: true })).toHaveCount(0);
  await control(page, "/invitation-event", { eventId: scene.eventId, nameAr: "اسم آخر" });
  await page.reload();
  await expect(page.getByRole("heading", { name: "اسم آخر", level: 1 })).toBeVisible();
  await expect(page.getByTestId("message-text-ar")).toContainText("دعوة إلى ملتقى الرياض: ");
  // A name the rule would refuse today changes nothing for an approved request: no warning beside a frozen text.
  await control(page, "/invitation-event", { eventId: scene.eventId, nameAr: "اتصل 0501234567" });
  await page.reload();
  await expect(page.getByTestId("message-text-ar")).toContainText("دعوة إلى ملتقى الرياض: ");
  await expect(page.getByText("can't go in a text message")).toHaveCount(0);
  await control(page, "/invitation-event", { eventId: scene.eventId, nameAr: "اسم آخر" });

  // The owner sees the state, the note and no counts; once sending has started, only rounded ones.
  await page.goto(dashboard);
  await expect(row.getByText("Approved", { exact: true })).toBeVisible();
  await expect(row).toContainText("Agreed by phone");
  await openMore(page, "Riyadh, Music, Technology");
  await expect(page.getByRole("menuitem", { name: "Withdraw the request" })).toBeVisible();
  await page.keyboard.press("Escape");
  await row.getByRole("link").click();
  await expect(opened.getByTestId("approved-cap")).toHaveText("50");
  await expect(opened).toContainText("Sending from");
  await expect(opened.getByTestId("count-sent")).toHaveCount(0);
  await control(page, "/invitation-started", { campaignId, sent: 1277, opened: 7, joined: 34 });
  // The drawer has an address of its own, so it is still open.
  await page.reload();
  await expect(opened.getByText("Sending", { exact: true })).toBeVisible();
  await expect(opened.getByTestId("count-sent")).toHaveText("1,270+");
  await expect(opened.getByTestId("count-opened")).toHaveText("Fewer than 10");
  await expect(opened.getByTestId("count-joined")).toHaveText("30+");
  await expect(page.locator("body")).not.toContainText("1,277");
  await expect(page.locator("body")).not.toContainText("1277");
  await expect(opened.getByRole("button", { name: /^More actions/ })).toHaveCount(0);

  // The link counts one open, however many times it is opened; the page shows the event and removes the token.
  const { token } = (await control(page, "/invitation-link", { campaignId })) as { token: string };
  const first = await openLinkAsStranger(browser, `/en/i#${token}`);
  await expect(first.page.getByTestId("invitation-event")).toHaveText("اسم آخر");
  await expect(first.page.getByText("You're invited to an event on Questify")).toBeVisible();
  await expect(first.page.getByRole("link", { name: "Open in Questify" })).toHaveAttribute(
    "href",
    /^\/en\/e\/[A-Za-z0-9]+$/,
  );
  expect(first.page.url()).not.toContain("#");
  expect(first.opens()).toBe(1);
  await expectNoSidewaysScroll(first.page);
  await first.page.evaluate(() => window.location.assign("#incomplete"));
  await expect(alert(first.page)).toHaveText("Incomplete invitation link");
  await expect(first.page.getByTestId("invitation-event")).toHaveCount(0);
  await expect(first.page).toHaveURL(/\/en\/i$/);
  expect(first.opens()).toBe(1);
  await first.close();
  const second = await openLinkAsStranger(browser, `/ar/i#${token}`);
  await expect(second.page.getByTestId("invitation-event")).toHaveText("اسم آخر");
  await expect(second.page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(second.page.getByText("دعوة إلى فعالية على Questify")).toBeVisible();
  await expect(second.page.getByRole("link", { name: "افتح في Questify" })).toHaveAttribute(
    "href",
    /^\/ar\/e\/[A-Za-z0-9]+$/,
  );
  await expectNoSidewaysScroll(second.page);
  // In the other language it is still this invitation, and no address holds its token.
  await second.page.getByRole("link", { name: "التبديل إلى English" }).click();
  await expect(second.page).toHaveURL(/\/en\/i$/);
  await expect(second.page.getByTestId("invitation-event")).toHaveText("اسم آخر");
  await expect(second.page.locator("html")).toHaveAttribute("lang", "en");
  // Back leads to the invitation as it was, and its address is still the short one.
  await second.page.goBack();
  await expect(second.page).toHaveURL(/\/ar\/i$/);
  await expect(second.page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(second.page.getByTestId("invitation-event")).toHaveText("اسم آخر");
  await second.close();
  await page.goto(`/en/console/invitations/${campaignId}`);
  await expect(page.getByTestId("counter-sent")).toHaveText("1,277");
  await expect(page.getByTestId("counter-opened")).toHaveText("1");

  // A link that is not ours, or has no token, says so and shows nothing.
  const unknown = await openLinkAsStranger(browser, "/en/i#AAAAAAAAAAAAAAAAAAAAAA");
  await expect(alert(unknown.page)).toHaveText("This invitation has ended");
  await unknown.close();
  const bare = await openLinkAsStranger(browser, "/en/i");
  await expect(alert(bare.page)).toHaveText("Incomplete invitation link");
  expect(bare.opens()).toBe(0);
  await bare.close();

  // The admin stops it with a note, behind the page's menu; the page says so and offers nothing more.
  await (await openPageMenu(page)).getByRole("menuitem", { name: "Stop sending" }).click();
  const stopping = page.getByRole("alertdialog", { name: /^Stop the invitations to .+\?$/ });
  await stopping.getByRole("button", { name: "Stop sending" }).click();
  await expect(stopping).toContainText("Write a note");
  await stopping.getByLabel("Note for the organizer").fill("Stopped at the organizer's request");
  await stopping.getByRole("button", { name: "Stop sending" }).click();
  await expect(page.getByText("Sending stopped", { exact: true })).toBeVisible();
  await expect(page.getByTestId("detail-state")).toHaveText("Cancelled");
  await expect(page.getByRole("button", { name: /^More actions/ })).toHaveCount(0);
});

test("in Arabic an owner asks and withdraws, the admin refuses with a note, and the pages read right to left", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const scene = await setUp(page, info.project.name);
  await page.goto(`/ar/organizers/${scene.organizerId}/events/${scene.eventId}/invitations`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "دعوات Questify", level: 1 })).toBeVisible();
  await expect(page.getByText("لم تُرسل أي دعوات بعد", { exact: true })).toBeVisible();
  await expectNoSidewaysScroll(page);

  // Ask, then withdraw (after a confirmation).
  const ask = async (count: string): Promise<void> => {
    const asking = await newRequest(page, "دعوة جديدة");
    await asking.getByLabel("عدد الدعوات").fill(count);
    await asking.getByRole("button", { name: "إرسال الطلب" }).click();
    await expect(asking).toBeHidden();
  };
  await ask("50");
  await expect(page.getByRole("status").filter({ hasText: "أُرسل الطلب" })).toHaveText(
    "أُرسل الطلب. سيتواصل معك فريق Questify بشأن السعر.",
  );
  const rows = page.locator("main").getByRole("listitem").filter({ hasText: "أي شخص" });
  await expect(rows).toContainText("بانتظار الاعتماد");
  await expect(rows).toContainText("الدعوات: 50");
  await expectNoSidewaysScroll(page);
  await openMore(page, "أي شخص");
  await page.getByRole("menuitem", { name: "سحب الطلب" }).click();
  await page
    .getByRole("alertdialog", { name: "سحب الطلب؟" })
    .getByRole("button", { name: "سحب الطلب" })
    .click();
  await expect(rows.getByText("ملغى", { exact: true })).toBeVisible();

  // Ask again; the admin finds it in the queue and refuses it with a note the owner reads.
  await ask("60");
  await expect(rows.first()).toContainText("بانتظار الاعتماد");
  const campaignId = await newestCampaign(page, scene);
  await page.goto("/ar/console/invitations");
  await expect(page.getByRole("heading", { name: "الدعوات", level: 1 })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.locator(`a[href$="/console/invitations/${campaignId}"]`).click();
  await expect(page.getByRole("heading", { name: "ملتقى نجد", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "النص الذي سيصل اللاعبين" })).toBeVisible();
  await expect(page.getByTestId("message-text-ar")).toContainText("دعوة إلى ملتقى نجد: ");
  await expect(page.getByTestId("estimate")).toHaveText(/^المطابقون الآن: [\d,]+$/);
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "رفض", exact: true }).click();
  const refusing = page.getByRole("alertdialog", { name: /^رفض الدعوات إلى .+؟$/ });
  await refusing.getByLabel("ملاحظة للجهة المنظِّمة").fill("السعر غير متفق عليه");
  await refusing.getByRole("button", { name: "رفض", exact: true }).click();
  await expect(page.getByText("رُفض الطلب", { exact: true })).toBeVisible();
  await expect(page.getByTestId("detail-state")).toHaveText("مرفوض");
  await page.goto(`/ar/organizers/${scene.organizerId}/events/${scene.eventId}/invitations`);
  const refused = rows.filter({ hasText: "مرفوض" });
  await expect(refused).toContainText("السعر غير متفق عليه");

  // The landing page, without a token, reads right to left too.
  await page.goto("/ar/i");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(alert(page)).toHaveText("رابط الدعوة غير مكتمل");
  await expectNoSidewaysScroll(page);
});

test("an editor reads the page but cannot ask or withdraw", async ({ page }, info) => {
  test.setTimeout(120_000);
  await freshAddress(page);
  await signIn(page, account("invite", info));
  await control(page, "/invitations-switch");
  await page.getByRole("link", { name: "Events" }).click();
  await page.getByRole("link", { name: "Tech Fest", exact: true }).click();
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
  await openFromMenu(page, "Invite");
  await openTab(page, "Questify invitations");
  await expect(page.getByRole("heading", { name: "Questify invitations", level: 1 })).toBeVisible();
  await expect(page.getByText("No invitations sent yet", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "New invitation" })).toHaveCount(0);
});

test("an organizer who is not a Questify admin does not find the console pages", async ({
  page,
}, info) => {
  await openBuilder(page, info.project.name);
  expect((await page.goto("/ar/console/invitations"))?.status()).toBe(404);
  const missing = await page.goto("/ar/console/invitations/44444444-4444-4444-8444-444444444444");
  expect(missing?.status()).toBe(404);
});
