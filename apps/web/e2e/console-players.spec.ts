import { expect, test, type Locator, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { linkFor } from "#e2e/mail.ts";
import { openMore } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;
const NOTE = "Ticket 5512 from the help desk";

/**
 * The console's player tools (T-704, T-705, T-709c), desktop and phone, English and Arabic: find a player by username,
 * open the record, and the actions, each in one dialog that asks why.
 */

/** Signs in as a new organizer made a platform admin, and enrolls one new player in its event; the player's name. */
async function adminWithPlayer(page: Page, project: string): Promise<string> {
  await openBuilder(page, project);
  const eventId = page.url().split("/").at(-2) ?? "";
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
  const username = `pt_${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
  const made = await page.request.post(`${CONTROL}/players`, {
    data: { eventId, usernames: [username] },
  });
  expect(made.status()).toBe(204);
  return username;
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function openRecord(page: Page, language: "en" | "ar", username: string): Promise<void> {
  await page.goto(`/${language}/console/players`);
  const main = page.getByRole("main");
  const [name, search] =
    language === "en"
      ? ["Username, mobile or email", "Search"]
      : ["اسم المستخدم أو الجوال أو البريد", "بحث"];
  // Before a search the page is its field, and the cursor stands in it.
  const field = main.getByRole("searchbox", { name, exact: true });
  await expect(field).toBeFocused();
  await field.fill(username);
  await main.getByRole("button", { name: search, exact: true }).click();
  await main.getByRole("link", { name: `@${username}` }).click();
  await expect(page.getByRole("heading", { name: `@${username}`, level: 1 })).toBeVisible();
}

/** Shows one of the record's three parts. */
const show = (page: Page, tab: string): Promise<void> =>
  page.locator("main nav").getByRole("button", { name: tab, exact: true }).click();

/** The one dialog that is open: a question that takes something away is an alert dialog, any other a plain one. */
const openDialog = (page: Page): Locator =>
  page.locator('[role="dialog"], [role="alertdialog"]').filter({ visible: true });

/** Fills why an action is done, sends it with its button, and waits until the dialog is gone. */
async function act(page: Page, button: string, reason: string): Promise<void> {
  const dialog = openDialog(page);
  await dialog.getByLabel("Reason", { exact: true }).selectOption({ label: reason });
  await dialog.getByLabel("Note for the Questify team").fill(NOTE);
  await dialog.getByRole("button", { name: button, exact: true }).click();
  await expect(dialog).toBeHidden();
}

/** Opens an action by its button on the page. */
async function press(page: Page, button: string): Promise<void> {
  await page.getByRole("main").getByRole("button", { name: button, exact: true }).click();
  await expect(openDialog(page)).toBeVisible();
}

/** Opens an action by its line in the menu beside the player's name. */
async function choose(page: Page, username: string, line: string): Promise<void> {
  await (await openMore(page, `@${username}`)).getByRole("menuitem", { name: line }).click();
  await expect(openDialog(page)).toBeVisible();
}

test("in English an admin finds a player, reads the record, changes the name and resets the sign-in", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const username = await adminWithPlayer(page, info.project.name);
  const earned = await page.request.post(`${CONTROL}/earned-tier`, {
    data: { username, achievementId: "events-attended", tier: "bronze" },
  });
  expect(earned.status()).toBe(204);
  await openRecord(page, "en", username);
  // Who it is stands over the tabs; the first of them has the ways to reach them beside what happened, and leaves out a
  // part with nothing in it.
  await expect(page.getByText(/^Level \d+$/)).toBeVisible();
  await expect(page.getByText(/^\d+ XP$/)).toBeVisible();
  for (const part of ["Contacts", "Achievements", "Account", "Marketing consent"]) {
    await expect(page.getByRole("region", { name: part })).toBeVisible();
  }
  for (const part of [/^Cases/, /^Questify actions/, "Username history"]) {
    await expect(page.getByRole("region", { name: part })).toHaveCount(0);
  }
  await expectNoSidewaysScroll(page);
  await show(page, "Events");
  await expect(page.getByRole("list", { name: "Events" }).getByRole("listitem")).toHaveCount(1);
  await show(page, "Points");
  await expect(page.getByText("No points yet")).toBeVisible();
  await expectNoSidewaysScroll(page);
  await show(page, "Profile");

  // Nothing is grey for what is missing: pressing says it under the fields and opens no contact.
  await press(page, "Show full contacts");
  await openDialog(page).getByRole("button", { name: "Show full contacts" }).click();
  const why = openDialog(page).getByLabel("Reason", { exact: true });
  await expect(why).toBeFocused();
  await expect(why).toHaveAccessibleDescription("Choose a reason");
  await act(page, "Show full contacts", "Support request");
  await expect(page.getByLabel("Full contacts (shown once)")).toBeVisible();

  const renamed = `${username}_x`;
  await choose(page, username, "Change username");
  await openDialog(page).getByLabel("New username").fill(renamed);
  await act(page, "Change username", "Offensive name");
  await expect(page.getByText("Username changed.")).toBeVisible();
  await expect(page.getByRole("heading", { name: `@${renamed}`, level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Username history" })).toContainText(
    "Changed by Questify",
  );

  await choose(page, renamed, "Reset sign-in");
  await act(page, "Reset sign-in", "Lost their phone or email");
  await expect(page.getByText(/^Signed out\. Devices: \d+\.$/)).toBeVisible();
  await expect(page.getByRole("region", { name: /^Questify actions/ })).toContainText(
    "Sign-in reset",
  );

  // Tiers can be taken only from a banned account.
  const menu = await openMore(page, `@${renamed}`);
  await expect(menu.getByRole("menuitem", { name: "Revoke tiers" })).toHaveCount(0);
  await menu.getByRole("menuitem", { name: "Ban account" }).click();
  await act(page, "Ban account", "Cheating");
  await expect(page.getByText("Account banned.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Lift ban" })).toBeVisible();
  const achievements = page.getByRole("region", { name: "Achievements" });
  await choose(page, renamed, "Revoke tiers");
  await expect(openDialog(page)).toContainText("What the player already got stays.");
  // The only tier is chosen already.
  await expect(openDialog(page).getByRole("checkbox", { name: "Wanderer · Bronze" })).toBeChecked();
  await act(page, "Revoke tiers", "Cheating");
  await expect(page.getByText("Tiers revoked.")).toBeVisible();
  await expect(achievements).toContainText("Revoked");
  await press(page, "Lift ban");
  await act(page, "Lift ban", "Banned by mistake");
  await expect(page.getByText("Ban lifted.")).toBeVisible();
  await choose(page, renamed, "Restore tiers");
  await act(page, "Restore tiers", "Banned by mistake");
  await expect(page.getByText("Tiers restored.")).toBeVisible();
  await expect(achievements).not.toContainText("Revoked");
  await expect(page.getByRole("button", { name: "Lift ban" })).toHaveCount(0);
  await expectNoSidewaysScroll(page);
});

test("support opens the way back to an earlier email, and the person walks through it", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(150_000);
  const username = await adminWithPlayer(page, info.project.name);
  const [first, present] = ["first", "other"].map((name) => `${name}.${username}@mail.test`);
  const changed = await page.request.post(`${CONTROL}/changed-email`, {
    data: { username, emails: [first, present] },
  });
  expect(changed.status()).toBe(204);

  await openRecord(page, "en", username);
  await choose(page, username, "Give back an earlier contact");
  await openDialog(page)
    .getByLabel("Earlier mobile number or email")
    .fill(first ?? "");
  await openDialog(page).getByLabel("Message language").selectOption("en");
  await act(page, "Send the link", "Someone else got in");
  await expect(
    page.getByText("Link sent. The account changes once the player confirms."),
  ).toBeVisible();
  await expect(page.getByText("Return link sent")).toBeVisible();

  // The person has the mailbox and nothing else: no seat, no cookie. Looking changes nothing, in either language.
  const link = await linkFor(first ?? "");
  const context = await browser.newContext();
  const person = await context.newPage();
  await person.goto(link.replace("/en/", "/ar/"));
  await expect(person.getByRole("button", { name: "استرجاع حسابي" })).toBeVisible();
  await expectNoSidewaysScroll(person);
  await person.goto(link);
  await expect(person.getByRole("heading", { name: "Get your account back" })).toBeVisible();
  await expect(person.getByText("f•••@mail.test")).toBeVisible();
  await person.getByRole("button", { name: "Get my account back" }).click();
  await expect(person.getByRole("heading", { name: "Your account is yours again" })).toBeVisible();
  const again = await context.newPage();
  await again.goto(link);
  await expect(again.getByRole("heading", { name: "Your account is yours again" })).toBeVisible();
  await context.close();

  await openRecord(page, "en", username);
  await expect(page.getByText(/^An earlier email returned on /)).toBeVisible();
});

test("in Arabic the player tools read right to left with Western digits", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const username = await adminWithPlayer(page, info.project.name);
  await openRecord(page, "ar", username);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByText(/^المستوى \d+$/)).toBeVisible();
  await expect(page.getByText(/^\d+ XP$/)).toBeVisible();
  await expect(page.getByRole("region", { name: "وسائل التواصل" })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await show(page, "النقاط");
  await expect(page.getByText("لا نقاط بعد")).toBeVisible();
  await expectNoSidewaysScroll(page);
});
