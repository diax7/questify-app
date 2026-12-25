import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { makeEvent, makeQuest, send, type Event } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * What a page offers: its main action once, also while there is nothing on it yet; nothing the server refuses while the
 * event is suspended (ADR-406); and on a phone an event's whole name over it.
 */
const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

const pages = ({ organizerId, eventId }: Event): string =>
  `/en/organizers/${organizerId}/events/${eventId}`;

/** Every page whose list begins empty, by what its button says. */
const FIRST = {
  quests: "Add quest",
  sessions: "Add a session",
  maps: "Add a map",
  sponsors: "Add a sponsor",
  community: "Add a community goal",
  operators: "Add operator",
  devices: "Pair a device",
  announcements: "Announce",
  boosts: "Start a boost",
  "players?view=excluded": "Add",
  rewards: "Add a reward",
  souvenirs: "Add a souvenir",
  prizes: "Add a prize",
} as const;

/** The page has been read: its heading is there, and no shape of what is still on its way. */
async function read(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("main [aria-busy='true']")).toHaveCount(0);
  await expect(page.getByRole("main").getByText("Loading…")).toHaveCount(0);
}

test("an empty page has its button once", async ({ page }, info) => {
  test.setTimeout(180_000);
  await openBuilder(page, info.project.name);
  const event = await makeEvent(page, { en: "Bare Fest" });
  for (const [slug, says] of Object.entries(FIRST)) {
    await read(page, `${pages(event)}/${slug}`);
    await expect(
      page.getByRole("main").getByRole("button", { name: says, exact: true }),
      slug,
    ).toHaveCount(1);
  }
});

test("a suspended event is there to read and offers no change", async ({ page, request }, info) => {
  test.setTimeout(180_000);
  await openBuilder(page, info.project.name);
  const event = await makeEvent(page, { en: "Shut Fest" });
  const { eventId } = event;
  await makeQuest(page, event, { en: "First lantern" });
  expect((await request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(204);
  await read(page, `${pages(event)}/quests`);
  await expect(page.getByRole("button", { name: "Add quest", exact: true }).first()).toBeVisible();
  await send(page, "POST", `/v1/admin/events/${eventId}/suspend`, {
    reason: "Prize desk reported for fraud",
  });

  const main = page.getByRole("main");
  for (const [slug, says] of Object.entries(FIRST)) {
    await read(page, `${pages(event)}/${slug}`);
    await expect(main.getByRole("note").filter({ hasText: "suspended" }), slug).toBeVisible();
    await expect(main.getByRole("button", { name: says, exact: true }), slug).toHaveCount(0);
  }
  // A quest is still opened and read, its code still printed; its menu holds nothing that changes it.
  await read(page, `${pages(event)}/quests`);
  const menu = await openMore(page, "First lantern");
  await expect(menu.getByRole("menuitem", { name: "QR code" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: /^(Hide|Duplicate|Delete)/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await main.getByRole("link", { name: /^First lantern/ }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByText("Read-only", { exact: true })).toBeVisible();
  await expect(drawer.getByRole("button", { name: /^Save/ })).toHaveCount(0);
  // The guided setup says so too, and leads back to the page that says why.
  await page.goto(`${pages(event)}/setup`);
  await expect(main.getByText("Read-only", { exact: true })).toBeVisible();
  await main.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${pages(event)}$`));
});

test("a live event's name has its line for itself on a phone", async ({ page, request }, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const event = await makeEvent(page, { en: "Riyadh Lantern Trail" });
  const live = await request.post(`${CONTROL}/event-status`, {
    data: { eventId: event.eventId, status: "live" },
  });
  expect(live.status()).toBe(204);
  await read(page, pages(event));
  const name = page.getByRole("main").getByRole("heading", { level: 1 });
  await expect(name).toHaveText("Riyadh Lantern Trail");
  const lines = await name.evaluate(
    (title) =>
      title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight),
  );
  expect(Math.round(lines)).toBe(1);
  await expect(
    page.getByRole("main").getByRole("link", { name: "Announce" }).first(),
  ).toBeVisible();
});
