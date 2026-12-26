import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { eventOf, makeEvent, makeQuest, send, type Event } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * What an open form is worth: nothing the page does by itself takes away what is typed in it, and what it opens with is what
 * the server has, also right after it was saved.
 */
const pages = ({ organizerId, eventId }: Event): string =>
  `/en/organizers/${organizerId}/events/${eventId}`;

/** Answers of a list stay on their way this long, as on a slow network. */
const SLOW_MS = 1_500;

/** The server takes the next PATCH, and is away for everything this page asks of it from then on, until `back` is called. */
async function awayAfterTheNextSave(page: Page): Promise<Readonly<{ back: () => void }>> {
  let away = false;
  await page.route("**/*", async (route) => {
    if (away) {
      await route.abort("connectionrefused");
    } else if (route.request().method() === "PATCH") {
      const response = await route.fetch();
      away = true;
      await route.fulfill({ response });
    } else {
      await route.fallback();
    }
  });
  return {
    back: () => {
      away = false;
    },
  };
}

test("what is typed outlives a server that goes away right after a save", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  await page.goto(`${pages(eventOf(page))}/details`);
  const name = page.getByLabel("Name in English", { exact: true });
  const title = page.getByLabel("Name in Arabic", { exact: true });
  await expect(name).toBeVisible();

  // The save changes the event's name, so the frame around the page is asked for again. The server is gone by then.
  const server = await awayAfterTheNextSave(page);
  await name.fill("Lantern Night");
  await page.getByRole("button", { name: /^Save( and publish)?$/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await title.fill("ليلة لم تُحفظ");
  // Longer than the page needs to ask, and to be told that nobody is there.
  await page.waitForTimeout(3_000);
  await expect(title).toHaveValue("ليلة لم تُحفظ");
  await expect(page.locator("main").getByText("Couldn't load")).toHaveCount(0);

  // Once it is back the frame follows by itself, and the text still stands.
  server.back();
  await expect(page.locator("header, nav").getByText("Lantern Night").first()).toBeAttached({
    timeout: 40_000,
  });
  await expect(title).toHaveValue("ليلة لم تُحفظ");
});

test("a form opened again right after it was saved holds what was saved", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const event = await makeEvent(page, { en: "Form Fest" });
  const api = `/v1/organizers/${event.organizerId}/events/${event.eventId}`;
  await send(page, "PUT", `${api}/shop`, {
    desk: { location: { ar: "القاعة ب", en: "Hall B" }, pin: null, hours: null },
    handoverConfirm: "collect_first",
  });
  await send(page, "POST", `${api}/rewards`, {
    kind: "item",
    name: { ar: "", en: "Lantern pin" },
    description: { ar: "", en: "" },
    price: 40,
    stock: 5,
    perPlayerLimit: null,
    opensAt: null,
    closesAt: null,
    section: null,
    tags: { new: false, limited: false },
  });
  await page.goto(`${pages(event)}/rewards`);
  const open = () =>
    page
      .locator("main")
      .getByRole("link", { name: /^Lantern pin/ })
      .click();
  const drawer = page.getByRole("dialog");
  const name = drawer.getByLabel("Name in English", { exact: true });
  const price = drawer.getByLabel("Price (points)");
  const save = async (): Promise<void> => {
    await drawer.getByRole("button", { name: "Save", exact: true }).click();
    await expect(drawer).toBeHidden();
  };

  await page.route(`**${api}/rewards`, async (route) => {
    if (route.request().method() === "GET") {
      await new Promise((go) => setTimeout(go, SLOW_MS));
    }
    await route.fallback();
  });
  await open();
  await price.fill("75");
  await save();
  await open();
  await expect(price).toHaveValue("75");
  await name.fill("Lantern pin, brass");
  await save();

  // The second save took nothing of the first one back.
  await page.reload();
  await open();
  await expect(name).toHaveValue("Lantern pin, brass");
  await expect(price).toHaveValue("75");
});

test("a drawer that cannot open leaves everybody on the page they are on", async ({
  page,
  request,
}, info) => {
  test.skip(info.project.name === "phone", "the way back is the same one");
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const event = eventOf(page);
  await makeQuest(page, event, { en: "Lantern gate" });
  const live = await request.post(`http://127.0.0.1:${CONTROL_PORT}/event-status`, {
    data: { eventId: event.eventId, status: "live" },
  });
  expect(live.status()).toBe(204);
  await page.goto(pages(event));
  await page.goto(`${pages(event)}/control`);
  const room = page.url();
  const title = page.getByRole("heading", { name: "Control room", level: 1 });
  await expect(title).toBeVisible();

  // The change is taken, and from then on nothing the page asks for is answered.
  let away = false;
  let slow = false;
  await page.route("**/v1/**", async (route) => {
    if (route.request().method() === "GET" && away) {
      await route.abort("connectionrefused");
      return;
    }
    if (route.request().method() === "GET" && slow) {
      await new Promise((go) => setTimeout(go, SLOW_MS));
    }
    await route.fallback();
  });
  const pin = async () =>
    (await openMore(page, "Lantern gate")).getByRole("menuitem", { name: /Up next|Unpin/ });
  const first = await pin();
  away = true;
  await first.click();
  const announce = page.getByRole("main").getByRole("button", { name: "Announce", exact: true });
  // Somebody in a hurry presses again while nothing has come.
  await announce.click();
  await announce.click();
  // Two parts of the page know this drawer's address, and only one step back is taken for it.
  await expect(page.getByRole("alert").filter({ hasText: "Couldn't load" })).toBeVisible({
    timeout: 20_000,
  });
  await page.waitForTimeout(1_000);
  expect(page.url()).toBe(room);
  await expect(title).toBeVisible();

  away = false;
  const drawer = page.getByRole("dialog", { name: "New announcement" });
  await announce.click();
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toBeHidden();
  expect(page.url()).toBe(room);

  // The same hurry on a slow network: the drawer comes, and is closed with one press.
  const second = await pin();
  slow = true;
  await second.click();
  await announce.click();
  await announce.click();
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(room);
});
