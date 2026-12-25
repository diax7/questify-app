import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { BUILDER_PASSWORD, openBuilder } from "#e2e/builder.ts";
import { control } from "#e2e/layout-fill.ts";
import { account, freshAddress, signIn, signInHere } from "#e2e/mail.ts";

/**
 * A session that ends while a page is open (CP6, CP12): the page says so and never just jumps to the sign-in page, the
 * way back leads to where the person was, and edits that are not saved stay on screen until they are signed in again.
 */
const ENDED = "Your session ended";

type Staff = Readonly<{ email: string; memberships: readonly { organizerId: string }[] }>;

/** An editor of the seeded organizer, signed in; returns where their organizer's pages are. */
async function openAsEditor(page: Page, name: string, info: TestInfo): Promise<string> {
  await freshAddress(page);
  await signIn(page, account(name, info));
  const me = (await (await page.request.get("/v1/staff/me")).json()) as Staff;
  return `/en/organizers/${me.memberships[0]?.organizerId ?? ""}`;
}

test("a page whose session ended says so, and signing in leads back to it", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const team = `${await openAsEditor(page, "keys", info)}/team`;
  await page.goto(`${team}?view=alerts`);
  const alerts = page.getByRole("checkbox", { name: "New cases to review" });
  await expect(alerts).toBeVisible();

  await page.context().clearCookies();
  await alerts.click();
  await expect(page.locator("main")).toContainText(ENDED);
  await expect(page).toHaveURL(new RegExp(`${team}\\?view=alerts$`));
  await page.locator("main").getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/en\/sign-in\?next=/);
  await signInHere(page, account("keys", info));
  await expect(page).toHaveURL(new RegExp(`${team}\\?view=alerts$`));
  await expect(alerts).toBeVisible();
});

test("edits that are not saved outlive the session: signing in from a second tab carries on with them", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const pages = await openAsEditor(page, "en", info);
  const listed = await page.request.get(`/v1${pages.slice("/en".length)}/events`);
  const { events } = (await listed.json()) as { events: readonly { id: string }[] };
  await page.goto(`${pages}/events/${events[0]?.id ?? ""}/details`);
  const name = page.getByLabel("Name in English", { exact: true });
  await expect(name).toBeVisible();
  await name.fill("A name nobody has saved");

  await page.context().clearCookies();
  const save = page.getByRole("button", { name: /^Save( and publish)?$/ });
  await save.click();
  const asking = page.getByRole("alertdialog").or(page.getByRole("dialog"));
  await expect(asking).toContainText(ENDED);

  // Closed, it leaves the person alone with their text: the page's own look at the session does not bring it back, the
  // next thing they do does.
  const looked = page.waitForResponse(/\/v1\/staff\/me$/);
  await asking.getByRole("button", { name: "Close" }).click();
  await looked;
  // The page hears of the answer a moment after the browser has it.
  await page.waitForTimeout(500);
  await expect(asking).toBeHidden();
  await expect(name).toHaveValue("A name nobody has saved");
  await save.click();
  await expect(asking).toContainText(ENDED);
  const [second] = await Promise.all([
    page.context().waitForEvent("page"),
    asking.getByRole("link", { name: "Sign in" }).click(),
  ]);
  await signInHere(second, account("en", info));
  await expect(second).toHaveURL(/\/en$/);
  await second.close();

  // The page looks every 15 seconds whether the person is back.
  await expect(asking).toBeHidden({ timeout: 40_000 });
  await expect(name).toHaveValue("A name nobody has saved");
});

test("an admin who opens a console page signed out comes back to that page after signing in", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  await openBuilder(page, info.project.name);
  const eventId = /\/events\/([^/]+)/.exec(page.url())?.[1] ?? "";
  await control(page, "/make-admin", { eventId });
  const { email } = (await (await page.request.get("/v1/staff/me")).json()) as Staff;

  await page.context().clearCookies();
  await page.goto("/en/console/health");
  await expect(page).toHaveURL(/\/en\/sign-in\?.*next=/);
  await signInHere(page, email, BUILDER_PASSWORD);
  await expect(page).toHaveURL(/\/en\/console\/health$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
