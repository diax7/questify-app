import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import {
  PASSWORD,
  acceptDocuments,
  account,
  codeFor,
  freshAddress,
  lastCodeFor,
  linkFor,
  signIn,
  signUp,
  signUpHere,
} from "#e2e/mail.ts";
import { openAccount, openFromMenu, openMore, openPageMenu } from "#e2e/nav.ts";
import { makeEvent } from "#e2e/new-event.ts";

const NEW_PASSWORD = "an organizer's own pass phrase";

/** An address no earlier run has used, so sign-up and invites start fresh every time. */
const uniqueEmail = (who: string, project: string): string =>
  `${who}.${project}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@riyadh.test`;

/** The password of an account that an invite makes. */
async function fillNewPassword(page: Page, password: string): Promise<void> {
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Type the password again", { exact: true }).fill(password);
}

const openTeam = async (page: Page): Promise<void> =>
  (await openAccount(page)).getByRole("menuitem", { name: "Team", exact: true }).click();

/** The line of one person or invite on the Team page. */
const onTeam = (page: Page, email: string): Locator =>
  page.getByRole("list", { name: "Members" }).getByRole("listitem").filter({ hasText: email });

/** A sentence with an address in it, which marks nobody sees may set apart from the words around it. */
const sentence = (...parts: readonly string[]): RegExp =>
  new RegExp(parts.map((part) => part.replaceAll(".", "\\.")).join("[\u2068\u2069]?"));

/** What can be done with one line of the team, from its menu. */
const doWith = async (page: Page, email: string, action: string): Promise<void> =>
  (await openMore(page, email)).getByRole("menuitem", { name: action, exact: true }).click();

/** Answers the first request for this part of an organizer as the API does once the sign-in is no longer fresh. */
async function asLaterThatDay(page: Page, part: string): Promise<void> {
  const body = { code: "reauth_required", message: "", correlationId: "e2e" };
  const refuse = (route: Route) => route.fulfill({ status: 403, json: body });
  await page.route(`**/v1/organizers/*/${part}`, refuse, { times: 1 });
}

/** The code from the email that makes the sign-in fresh again (ADR-859); what was refused then goes out by itself. */
async function confirmByEmail(page: Page, email: string): Promise<void> {
  const before = lastCodeFor(email);
  const asking = page.getByRole("dialog", { name: "Confirm it's you" });
  await asking.getByRole("button", { name: "Send the code" }).click();
  await asking
    .getByRole("textbox", { name: "Code", exact: true })
    .fill(await codeFor(email, before));
  await asking.getByRole("button", { name: "Confirm", exact: true }).click();
}

/** Sends the owner's invite to an address that is not on the team: from the owner's own line. */
async function handOver(page: Page, owner: string, heir: string): Promise<Locator> {
  await doWith(page, owner, "Transfer ownership");
  const transfer = page.getByRole("dialog", { name: "Transfer ownership" });
  await transfer.getByRole("textbox", { name: "Email" }).fill(heir);
  await transfer.getByRole("button", { name: "Send the owner invite" }).click();
  return page.getByRole("alertdialog");
}

test("signs up as a new organizer and lands home as its owner", async ({ page }, info) => {
  await freshAddress(page);
  const email = uniqueEmail("founder", info.project.name);
  await page.goto("/en/sign-in");
  await page.getByRole("link", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/en\/sign-up$/);
  await signUpHere(page, "Riyadh Expo", email, NEW_PASSWORD);
  await expect(page.locator("main").getByText("Riyadh Expo").first()).toBeVisible();
  await expect(page.getByText("Owner", { exact: true })).toBeVisible();
});

test("opens each organizer document from the sign-up page", async ({ page }) => {
  await freshAddress(page);
  await page.goto("/en/legal/organizer_terms");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await page.goto("/ar/legal/organizer_dpa");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  expect((await page.goto("/en/legal/cookie_policy"))?.status()).toBe(404);
});

test("opens each player document in both languages, and the contact page", async ({ page }) => {
  await freshAddress(page);
  // A document names itself whether it is published (console-legal.spec publishes the guidelines in the same run) or
  // not yet. A draft is never shown, and nor is a place somebody still has to fill in.
  for (const [id, ar, en] of [
    ["terms_of_use", "شروط الاستخدام", "Terms of use"],
    ["privacy_policy", "سياسة الخصوصية", "Privacy policy"],
    ["community_guidelines", "إرشادات المجتمع", "Community guidelines"],
  ] as const) {
    const shown = page.locator("main");
    await page.goto(`/en/legal/${id}`);
    await expect(shown.getByText(en, { exact: true })).toBeVisible();
    await expect(shown).not.toContainText(/\{\{|draft/i);
    await page.goto(`/ar/legal/${id}`);
    await expect(shown.getByText(ar, { exact: true })).toBeVisible();
    await expect(shown).not.toContainText(/\{\{|مسودة/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  }
  await page.goto("/en/contact");
  await expect(page.getByRole("heading", { level: 1, name: "Contact us" })).toBeVisible();
  await page.goto("/ar/contact");
  await expect(page.getByRole("heading", { level: 1, name: "تواصل معنا" })).toBeVisible();
});

test("an owner invites an editor, who joins with a new password and the emailed code", async ({
  page,
  browser,
}, info) => {
  // Two people sign up and sign in here, each with an emailed code.
  test.setTimeout(90_000);
  await freshAddress(page);
  const ownerEmail = uniqueEmail("owner", info.project.name);
  await signUp(page, "Najd Team Co", ownerEmail, NEW_PASSWORD);

  // An event for the editor to look at: the ranking switch is the owner's (FR-607).
  const { organizerId, eventId } = await makeEvent(page, { en: "Team Rally" });
  const eventPage = `/en/organizers/${organizerId}/events/${eventId}`;
  await page.goto(`${eventPage}/features`);
  await expect(page.getByRole("checkbox", { name: "Show the ranking in the app" })).toBeChecked();
  await openTeam(page);
  const editorEmail = uniqueEmail("editor", info.project.name);
  await page.getByRole("button", { name: "Invite an editor" }).click();
  const invite = page.getByRole("dialog", { name: "Invite an editor" });
  await invite.getByRole("textbox", { name: "Email" }).fill(editorEmail);
  await invite.getByRole("radio", { name: "Chosen events" }).check();
  // Nothing chosen is never sent as "all events": the form says what is missing.
  await invite.getByRole("button", { name: "Send the invite" }).click();
  await expect(invite.getByRole("alert")).toHaveText("Choose at least one event.");
  await invite.getByRole("checkbox", { name: "Team Rally" }).check();
  await invite.getByRole("button", { name: "Send the invite" }).click();
  await expect(page.getByText("We sent the invite.")).toBeVisible();
  await expect(onTeam(page, editorEmail)).toContainText("Invited");
  await expect(onTeam(page, editorEmail)).toContainText("Team Rally");

  // The owner's own email alerts (T-503, FR-1727): all on to begin with, each saved as soon as it is switched.
  const flags = page.getByRole("checkbox", { name: "New cases to review" });
  await page.getByRole("button", { name: "Email alerts" }).click();
  await expect(flags).toBeChecked();
  await flags.uncheck();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(flags).not.toBeChecked();

  const guest = await browser.newContext();
  const editor = await guest.newPage();
  try {
    await freshAddress(editor);
    const inviteLink = await linkFor(editorEmail);
    await editor.goto(inviteLink.split("#")[0] ?? "/en/invite");
    await expect(editor.getByRole("heading", { name: "Team invite unavailable" })).toBeVisible();
    await editor.evaluate((url) => window.location.assign(url), inviteLink);
    await expect(
      editor.getByText("You are invited to join Najd Team Co as an editor."),
    ).toBeVisible();
    await expect(editor).not.toHaveURL(/token=/);
    // Read in the other language and back, it is still the same invite, and no address holds its token.
    await editor.getByRole("link", { name: "Switch to العربية" }).click();
    await expect(editor).toHaveURL(/\/ar\/invite$/);
    await expect(editor.getByText(editorEmail).first()).toBeVisible();
    await editor.getByRole("link", { name: "التبديل إلى English" }).click();
    await expect(editor).toHaveURL(/\/en\/invite$/);
    await fillNewPassword(editor, NEW_PASSWORD);
    await editor.getByRole("button", { name: "Accept the invite" }).click();
    await editor.getByRole("textbox", { name: "Sign-in code" }).fill(await codeFor(editorEmail));
    await editor.getByRole("button", { name: "Sign in" }).click();
    await expect(editor).toHaveURL(/\/en$/);
    await expect(editor.locator("main").getByText("Najd Team Co")).toBeVisible();
    await expect(editor.getByText("Editor", { exact: true })).toBeVisible();
    await editor.getByRole("link", { name: "Team", exact: true }).click();
    await expect(editor.getByText(ownerEmail)).toBeVisible();
    await expect(editor.getByRole("button", { name: "Invite an editor" })).toHaveCount(0);
    // The editor's alerts are their own: the owner's choice did not reach them, and they save theirs.
    await editor.getByRole("button", { name: "Email alerts" }).click();
    const editorFlags = editor.getByRole("checkbox", { name: "New cases to review" });
    await expect(editorFlags).toBeChecked();
    await editor.getByRole("checkbox", { name: "Content is unpublished" }).uncheck();
    await expect(editor.getByText("Saved", { exact: true })).toBeVisible();
    await openFromMenu(editor, "Events");
    await expect(editor.getByRole("link", { name: "Team Rally" })).toBeVisible();
    await expect(editor.getByRole("link", { name: "New event" })).toHaveCount(0);
    const list = editor.url();
    await editor.goto(`${list}/new`);
    await expect(editor.getByText("Ask the owner to create the event")).toBeVisible();
    // The events an editor may open are the button that changes them.
    await openTeam(page);
    await page.getByRole("button", { name: `Team Rally: ${editorEmail}` }).click();
    const access = page.getByRole("dialog", { name: editorEmail });
    await expect(access.getByRole("checkbox", { name: "Team Rally" })).toBeChecked();
    await access.getByRole("radio", { name: "All events" }).check();
    await access.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Event access saved.")).toBeVisible();
    await expect(onTeam(page, editorEmail)).toContainText("All events");
    await editor.goto(list);
    await expect(editor.getByRole("link", { name: "New event" })).toBeVisible();
    await editor.goto(`${eventPage}/features`);
    // An editor reads which features are on, the ranking (FR-607), share-quest (T-303), meet-someone (T-303c), mini-game
    // (T-305), community (T-306b), flash-quest and double-points (T-307), help-desk (T-310), and shop, live-poll, map and
    // agenda (T-602) ones, and has no switch to change them.
    for (const name of [
      "Ranking",
      "Today's ranking",
      "Share quests",
      "Meet-someone quests",
      "Mini-games",
      "Community goals",
      "Flash quests",
      "Double points",
      "Help desk",
      "Shop",
      "Live polls",
      "Maps",
      "Agenda",
    ]) {
      const row = editor
        .getByRole("listitem")
        .filter({ has: editor.getByText(name, { exact: true }) });
      await expect(row.getByText("On", { exact: true })).toBeVisible();
    }
    await expect(editor.getByRole("checkbox")).toHaveCount(0);
    // This event lasts one day, so the streak is off, and its info button says why.
    await expect(
      editor.getByText("A streak needs an event that lasts more than one day."),
    ).toBeAttached();
    // The accent colour is the owner's or an editor's (FR-1023).
    await editor.goto(`${eventPage}/design`);
    await expect(editor.getByRole("radio", { name: "Sky" })).toBeEnabled();

    // Leaving, removing an editor and handing over ownership each ask first (FR-1031): Cancel changes nothing.
    await openTeam(editor);
    const leave = async () =>
      (await openPageMenu(editor)).getByRole("menuitem", { name: "Leave this organizer" }).click();
    await leave();
    const leaving = editor.getByRole("alertdialog");
    await expect(leaving).toContainText("You lose access to its events now.");
    await leaving.getByRole("button", { name: "Cancel" }).click();
    await expect(leaving).toHaveCount(0);
    await expect(onTeam(editor, editorEmail)).toBeVisible();

    await doWith(page, editorEmail, "Remove");
    const removing = page.getByRole("alertdialog");
    await expect(removing).toContainText(
      sentence(editorEmail, " loses access to this organizer now."),
    );
    await removing.getByRole("button", { name: "Cancel" }).click();
    await expect(onTeam(page, editorEmail)).toBeVisible();

    // The organizer can go to an editor from their own line, or to an address that is not on the team.
    await doWith(page, editorEmail, "Make owner");
    const making = page.getByRole("alertdialog");
    await expect(making).toContainText(sentence("An owner invite goes to ", editorEmail, "."));
    await making.getByRole("button", { name: "Cancel" }).click();
    const heir = uniqueEmail("heir", info.project.name);
    const handing = await handOver(page, ownerEmail, heir);
    await expect(handing).toContainText(sentence("An owner invite goes to ", heir, "."));
    await handing.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Discard" }).click();
    await expect(onTeam(page, heir)).toHaveCount(0);

    // Whoever has owned the organizer is removed only after a fresh sign-in: the code comes in between.
    await asLaterThatDay(page, "members/*");
    await doWith(page, editorEmail, "Remove");
    await removing.getByRole("button", { name: "Remove" }).click();
    await confirmByEmail(page, ownerEmail);
    await expect(onTeam(page, editorEmail)).toHaveCount(0);
  } finally {
    await guest.close();
  }
});

test("an owner hands over to someone new, who owns the organizer after the emailed code", async ({
  page,
  browser,
}, info) => {
  // Two people sign up here, each with an emailed code.
  test.setTimeout(90_000);
  await freshAddress(page);
  const heir = uniqueEmail("heir", info.project.name);
  const former = uniqueEmail("former", info.project.name);
  await signUp(page, "Handover Co", former, NEW_PASSWORD);
  // On Home the account menu names no team: the card of the only organizer leads to it.
  await page.getByRole("link", { name: "Team", exact: true }).click();
  await asLaterThatDay(page, "ownership");
  const handing = await handOver(page, former, heir);
  await handing.getByRole("button", { name: "Send the owner invite" }).click();
  await confirmByEmail(page, former);
  await expect(page.getByText("We sent the invite.")).toBeVisible();
  await expect(onTeam(page, heir)).toContainText("Invited");

  const guest = await browser.newContext();
  const next = await guest.newPage();
  try {
    await freshAddress(next);
    await next.goto(await linkFor(heir));
    await expect(
      next.getByText("You are invited to become the owner of Handover Co."),
    ).toBeVisible();
    await fillNewPassword(next, NEW_PASSWORD);
    await next.getByRole("button", { name: "Accept the invite" }).click();
    await next.getByRole("textbox", { name: "Sign-in code" }).fill(await codeFor(heir));
    // The new account exists, and the organizer still belongs to the person who sent the invite.
    await page.reload();
    await expect(onTeam(page, former)).toContainText("Owner");
    await next.getByRole("button", { name: "Sign in" }).click();
    await expect(next).toHaveURL(/\/en$/);
    await expect(next.locator("main").getByText("Handover Co").first()).toBeVisible();
    await expect(next.getByText("Owner", { exact: true })).toBeVisible();
  } finally {
    await guest.close();
  }
  await page.goto("/en");
  await expect(page.getByText("Editor", { exact: true })).toBeVisible();
});

test("someone with an account creates a second organizer from the account menu", async ({
  page,
}, info) => {
  await freshAddress(page);
  await signIn(page, account("creator", info), PASSWORD);
  await (await openAccount(page)).getByRole("menuitem", { name: "New organizer" }).click();
  await page.getByLabel("Organizer name").fill(`Second Venture ${info.project.name}`);
  await acceptDocuments(page);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(
    page.locator("main").getByText(`Second Venture ${info.project.name}`).first(),
  ).toBeVisible();
});

test.describe("an Arabic browser", () => {
  test.use({ locale: "ar-SA" });

  test("shows the sign-up form right to left without sideways scrolling", async ({ page }) => {
    await freshAddress(page);
    await page.goto("/ar/sign-up");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "إنشاء حساب" })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
