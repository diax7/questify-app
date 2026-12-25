import { expect, test, type Page } from "@playwright/test";
import { BUILDER_PASSWORD, openBuilder } from "#e2e/builder.ts";
import { codeFor, linkFor } from "#e2e/mail.ts";
import { openPageMenu } from "#e2e/nav.ts";
import { CONTROL_PORT, WEB_ORIGIN } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;
const REASON = "Owner called back on the number on file";

/** The organizer and event ids of the builder page a run just opened (`…/organizers/{id}/events/{id}/quests`). */
function idsOf(page: Page): { organizerId: string; eventId: string } {
  const parts = new URL(page.url()).pathname.split("/");
  return { organizerId: parts[3] ?? "", eventId: parts[5] ?? "" };
}

/** The change waits behind the page's menu; its dialog is the asking itself, so nothing asks a second time. */
async function startChange(page: Page, moved: string): Promise<void> {
  await (await openPageMenu(page)).getByRole("menuitem", { name: "Change sign-in email" }).click();
  const dialog = page.getByRole("alertdialog", {
    name: /^Change the owner's sign-in email for .+\?$/,
  });
  await dialog.getByLabel("New email").fill(moved);
  await dialog.getByLabel("How you checked identity").selectOption({ label: "Identity document" });
  await dialog.getByLabel("Reason", { exact: true }).fill(REASON);
  await dialog.getByRole("button", { name: "Send the code" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("The code was sent to the new email.")).toBeVisible();
  // The name of the address is kept apart from the sentence's own direction, so signs that are not seen stand around it.
  await expect(page.getByText(/^Waiting for the owner to confirm /)).toContainText(moved);
}

/** A real second request goes to the address we just confirmed. Its Stop link opens in the existing tab. */
async function stopChange(ownerPage: Page, link: string): Promise<void> {
  const url = new URL(link);
  expect(url.pathname).toBe("/en/email-change/stop");
  const invalid = ownerPage.getByText("This link isn't valid. Open it from the email again.");
  const stop = ownerPage.getByRole("button", { name: "Stop the change" });
  let submissions = 0;
  ownerPage.on("request", (request) => {
    if (new URL(request.url()).pathname === "/v1/staff/auth/email-change/stop") submissions += 1;
  });
  await ownerPage.goto(url.pathname);
  await expect(invalid).toBeVisible();
  await ownerPage.evaluate((target) => window.location.assign(target), url.pathname + url.hash);
  await expect(stop).toBeVisible();
  await expect(ownerPage).toHaveURL(/\/en\/email-change\/stop$/);
  expect(submissions).toBe(0);
  await stop.click();
  const stopped = ownerPage.getByText("The change is stopped. Contact Questify support.");
  await expect(stopped).toBeVisible();
  await ownerPage.evaluate(() => window.location.assign("#incomplete"));
  await expect(invalid).toBeVisible();
  await expect(stopped).toHaveCount(0);
  await expect(stop).toHaveCount(0);
  await expect(ownerPage).toHaveURL(/\/en\/email-change\/stop$/);
  expect(submissions).toBe(1);
}

/**
 * The owner email change (T-701b, FR-1784), desktop and phone: an admin starts it from the menu of another organizer's
 * page; the owner opens the emailed link, types the code and the password, and the console shows the new address. The
 * confirm page reads right to left in Arabic.
 */
test("an admin starts an owner email change and the owner confirms it with the code and password", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(240_000);
  const ownerContext = await browser.newContext({
    baseURL: info.project.use.baseURL ?? WEB_ORIGIN,
  });
  const ownerPage = await ownerContext.newPage();
  await openBuilder(ownerPage, info.project.name);
  const other = idsOf(ownerPage);
  await openBuilder(page, info.project.name);
  const mine = idsOf(page);
  expect(
    (
      await page.request.post(`${CONTROL}/make-admin`, { data: { eventId: mine.eventId } })
    ).status(),
  ).toBe(204);

  await page.goto(`/en/console/organizers/${other.organizerId}`);
  const moved = `moved.${info.project.name}.${Date.now()}@riyadh.test`;
  await startChange(page, moved);

  const link = await linkFor(moved);
  const code = await codeFor(moved);
  await ownerPage.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(
    ownerPage.getByRole("heading", { name: "Confirm your new sign-in email" }),
  ).toBeVisible();
  await ownerPage.getByLabel("Code from the email").fill(code);
  await ownerPage.getByLabel("Current password").fill(BUILDER_PASSWORD);
  await ownerPage.getByRole("button", { name: "Confirm" }).click();
  await expect(ownerPage.getByRole("status")).toHaveText(`Done. Sign in with ${moved}.`);
  const overflow = await ownerPage.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  // A change that is done leaves the page: the owner's new address stands under the title.
  await page.reload();
  await expect(page.getByRole("main")).toContainText(moved);
  await expect(page.getByText(/^Waiting for the owner to confirm /)).toHaveCount(0);
  await startChange(page, `second.${moved}`);
  await stopChange(ownerPage, await linkFor(moved, link));
  // One that the old address stopped stays, because somebody has to call.
  await page.reload();
  await expect(
    page.getByText(/^Stopped from the old address at .* Call the organizer\.$/),
  ).toBeVisible();
  await ownerContext.close();
});

test("the Arabic confirm page without a link reads right to left and says the link is not valid", async ({
  page,
}) => {
  await page.goto("/ar/email-change");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "تأكيد بريد الدخول الجديد" })).toBeVisible();
  await expect(page.getByText("الرابط غير صالح. افتحه من البريد مرة أخرى.")).toBeVisible();
});

test("a late email change preview cannot replace the form for a newer fragment", async ({
  page,
}) => {
  const older = "a".repeat(43);
  const newer = "b".repeat(43);
  const viewed: string[] = [];
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/v1/staff/auth/email-change/view", async (route) => {
    const { token } = route.request().postDataJSON() as { token: string };
    viewed.push(token);
    if (token === older) await held;
    await route.fulfill({
      json: {
        organizerName: token === older ? "Old organizer" : "Current organizer",
        newEmailMasked: "n•••@e•••.test",
      },
    });
  });
  await page.goto(`/en/email-change?source=mail#token=${older}`);
  await expect.poll(() => viewed).toEqual([older]);
  await page.evaluate((token) => window.location.assign(`#token=${token}`), newer);
  const current = page.getByText(/Current organizer/);
  await expect(current).toBeVisible();
  await expect(page).toHaveURL(/\/en\/email-change\?source=mail$/);
  const code = page.getByLabel("Code from the email");
  await code.fill("123456");
  const late = page.waitForResponse("**/v1/staff/auth/email-change/view");
  release?.();
  await (await late).finished();
  await page.getByLabel("Current password").fill("unsent");
  await expect(current).toBeVisible();
  await expect(code).toHaveValue("123456");
  await page.evaluate(() => window.location.assign("#incomplete"));
  await expect(
    page.getByText("This link isn't valid. Open it from the email again."),
  ).toBeVisible();
  await expect(code).toHaveCount(0);
  expect(viewed).toEqual([older, newer]);
});
