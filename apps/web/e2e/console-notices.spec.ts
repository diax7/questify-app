import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CHANGED_MEANWHILE, colleague } from "#e2e/colleague.ts";
import { openMore } from "#e2e/nav.ts";
import { CONTROL_PORT, WEB_ORIGIN } from "#e2e/paths.ts";

const WEB = WEB_ORIGIN;
const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;
const HEADERS = { origin: WEB };

/**
 * The console's Maintenance tab, with the banner of the home page in it (T-703b, FR-1771, FR-1772), desktop and phone, English and Arabic. The platform
 * settings are shared by every spec, so these tests pause only the event they create (never the whole platform, which
 * would hold every other spec's players) and take the banner down before they end.
 */
async function asAdmin(
  page: Page,
  project: string,
): Promise<{ eventId: string; joinCode: string }> {
  await openBuilder(page, project);
  const eventId = page.url().split("/").at(-2) ?? "";
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
  expect(
    (await page.request.delete("/v1/admin/switches/banner", { headers: HEADERS })).status(),
  ).toBe(204);
  const organizerId = /\/organizers\/([^/]+)\//.exec(page.url())?.[1] ?? "";
  const event = await page.request.get(`/v1/organizers/${organizerId}/events/${eventId}`);
  const joinCode = ((await event.json()) as { event: { joinCode: string } }).event.joinCode;
  return { eventId, joinCode };
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

type Notices = {
  maintenance: {
    global: { en: string } | null;
    events: { eventId: string; message: { en: string } }[];
  };
  banner: { message: { en: string }; startsAt: string; endsAt: string } | null;
};

const noticesOf = async (page: Page): Promise<Notices> =>
  (await (await page.request.get("/v1/admin/switches/notices")).json()) as Notices;

test("in English an event is paused with a message, then resumed", async ({ page }, info) => {
  test.setTimeout(120_000);
  const { eventId, joinCode } = await asAdmin(page, info.project.name);
  await page.goto("/en/console/switches?tab=notices");
  const row = page.getByRole("listitem").filter({ hasText: joinCode });
  await page.getByRole("button", { name: "Pause an event" }).click();
  // Which event comes first, by its code: a wrong one is said under the field.
  const which = page.getByRole("dialog", { name: "Pause an event" });
  await expect(row).toHaveCount(0);
  const code = which.getByLabel("Event join code");
  await expect(code).toBeFocused();
  await which.getByRole("button", { name: "Continue" }).click();
  await expect(which.getByText("Enter the join code: 4 to 12 letters or numbers.")).toBeVisible();
  await expect(code).toBeFocused();
  await code.fill("NOBODY99");
  await which.getByRole("button", { name: "Continue" }).click();
  await expect(which.getByText("No event has this code.")).toBeVisible();
  await expect(code).toBeFocused();
  await code.fill(joinCode);
  await which.getByRole("button", { name: "Continue" }).click();
  await expect(which).toBeHidden();

  // Then the question, which names the event and holds the words its players read.
  const asked = page.getByRole("alertdialog", { name: /^Pause play in .+\?$/ });
  await asked.getByRole("button", { name: "Pause play", exact: true }).click();
  await expect(asked.getByText("Write it in Arabic or English.")).toHaveCount(1);
  await expect(asked.getByLabel("Message in English")).toBeFocused();
  // One language is enough: players of the other one read it too.
  await asked.getByLabel("Message in English").fill("Back at noon.");
  await asked.getByRole("button", { name: "Pause play", exact: true }).click();
  await expect(asked).toBeHidden();
  await expect(page.getByText(/^Play is paused in /)).toBeVisible();
  await expect(row).toContainText("Paused");
  await expect(row).toContainText("Back at noon.");
  expect((await noticesOf(page)).maintenance.events.map((event) => event.eventId)).toContain(
    eventId,
  );

  await row.getByRole("button", { name: /^Resume play: / }).click();
  await expect(page.getByText("Play is on again")).toBeVisible();
  await expect(row).toHaveCount(0);
  expect((await noticesOf(page)).maintenance.events.map((event) => event.eventId)).not.toContain(
    eventId,
  );
});

test("in English pausing the whole platform asks first, and Cancel leaves play running", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/switches?tab=notices");
  await (await openMore(page, "Every event")).getByRole("menuitem", { name: "Pause play" }).click();
  const asked = page.getByRole("alertdialog", { name: "Pause play in every event?" });
  await expect(asked).toBeVisible();
  // Players always read why: without the words nothing is sent.
  await asked.getByRole("button", { name: "Pause play", exact: true }).click();
  await expect(asked.getByText("Write it in Arabic or English.")).toHaveCount(1);
  expect((await noticesOf(page)).maintenance.global).toBeNull();
  await asked.getByRole("button", { name: "Cancel" }).click();
  await expect(asked).toBeHidden();
  expect((await noticesOf(page)).maintenance.global).toBeNull();
});

test("in English the banner is scheduled with a window the apps read, then removed", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/switches?tab=notices");
  await page.getByRole("button", { name: "New banner" }).click();
  const drawer = page.getByRole("dialog", { name: "New banner" });
  await drawer.getByLabel("Message in English").fill("Opening night is here.");
  await drawer.getByLabel("Message in Arabic").fill("ليلة الافتتاح وصلت.");
  await drawer.getByLabel("Starts (Riyadh time)").fill("2030-11-01T10:00");
  await drawer.getByLabel("Ends (Riyadh time)").fill("2030-11-01T09:00");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer.getByLabel("Ends (Riyadh time)")).toBeFocused();
  await drawer.getByLabel("Ends (Riyadh time)").fill("2030-11-01T20:00");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toBeHidden();
  const row = page.getByRole("listitem").filter({ hasText: "Opening night is here." });
  await expect(row).toContainText("Scheduled");

  const read = (await (await page.request.get("/v1/config")).json()) as Notices;
  expect(read.banner).toMatchObject({
    message: { en: "Opening night is here." },
    startsAt: "2030-11-01T07:00:00.000Z",
    endsAt: "2030-11-01T17:00:00.000Z",
  });

  // Removing it asks nothing, because it can be undone.
  const remove = async () =>
    (await openMore(page, "Opening night is here."))
      .getByRole("menuitem", { name: "Remove banner" })
      .click();
  await remove();
  await expect(page.getByText("No banner")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row).toBeVisible();
  await remove();
  await expect.poll(async () => (await noticesOf(page)).banner).toBeNull();
  const cleared = (await (await page.request.get("/v1/config")).json()) as Notices;
  expect(cleared.banner).toBeNull();
});

test("in Arabic the tab mirrors, names its parts, and does not scroll sideways", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/switches");
  await page.getByRole("button", { name: "الصيانة", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("region", { name: "اللعب في الفعاليات" })).toContainText(
    "كل الفعاليات",
  );
  await expect(page.getByRole("heading", { name: "لافتة الصفحة الرئيسية" })).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("a banner a colleague changed meanwhile is neither saved over nor taken away", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  const banner = {
    message: { ar: "ليلة الافتتاح", en: "Opening night" },
    startsAt: "2030-11-01T07:00:00.000Z",
    endsAt: "2030-11-01T17:00:00.000Z",
  };
  const theirs = (part: object) =>
    colleague(page, "PUT", "/switches/banner", { ...banner, ...part });
  await theirs({});
  await page.goto("/en/console/switches?tab=notices");
  await page.getByRole("link", { name: "Opening night" }).click();
  const drawer = page.getByRole("dialog", { name: "Home banner" });
  await drawer.getByLabel("Message in English").fill("Opening night is near");
  await theirs({ endsAt: "2030-11-01T18:00:00.000Z" });
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(drawer.getByLabel("Ends (Riyadh time)")).toHaveValue("2030-11-01T21:00");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toBeHidden();
  expect((await noticesOf(page)).banner).toMatchObject({
    message: { en: "Opening night is near" },
    endsAt: "2030-11-01T18:00:00.000Z",
  });

  await theirs({ message: { ar: "", en: "Their banner" } });
  await (
    await openMore(page, "Opening night is near")
  )
    .getByRole("menuitem", { name: "Remove banner" })
    .click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Their banner" })).toBeVisible();
  await (
    await openMore(page, "Their banner")
  )
    .getByRole("menuitem", { name: "Remove banner" })
    .click();
  await expect.poll(async () => (await noticesOf(page)).banner).toBeNull();
});
