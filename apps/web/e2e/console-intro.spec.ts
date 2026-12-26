import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CHANGED_MEANWHILE, colleague, heldBy } from "#e2e/colleague.ts";
import { openMore, openPageMenu } from "#e2e/nav.ts";
import { API_ORIGIN, CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;
const API = API_ORIGIN;
const SHIPPED = ["join", "quests", "points", "prizes"];

/**
 * The console's intro-cards page (T-802b, FR-1803), English and Arabic: the four cards move and hide, the last one shown
 * has a lock in its switch's place, a save reaches the public configuration at once, and the last change can be undone. The
 * layout is one document for the platform, so only the desktop run edits it (the layout check walks the page on both).
 */
async function asAdmin(page: Page, project: string): Promise<void> {
  await openBuilder(page, project);
  const eventId = page.url().split("/").at(-2) ?? "";
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** What any app downloads before it signs in: the cards the intro plays, in order. */
async function published(page: Page): Promise<string[]> {
  const response = await page.request.get(`${API}/v1/config`);
  expect(response.status()).toBe(200);
  return ((await response.json()) as { playerIntro: { cards: string[] } }).playerIntro.cards;
}

const cardRows = (page: Page) =>
  page.getByRole("list", { name: /^(Cards|البطاقات)$/ }).getByRole("listitem");

/** Puts back what a test and its colleague changed, whatever state it ended in. */
let putBack: (() => Promise<void>) | undefined;
test.afterEach(async () => {
  const restore = putBack;
  putBack = undefined;
  await restore?.();
});

test("cards move and hide, a save reaches the apps at once, and the last change is undone", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "the intro is one document for the platform");
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/intro");
  await expect(page.getByRole("heading", { name: "Intro cards", level: 1 })).toBeVisible();
  const save = page.getByRole("button", { name: "Save", exact: true });
  const points = page.getByRole("checkbox", { name: "Show Earn points and climb the ranking" });

  await expect(cardRows(page)).toHaveCount(4);
  await expect(cardRows(page).getByRole("img", { name: "Always shown" })).toHaveCount(0);
  await expect(cardRows(page).first()).toContainText("Join an event");
  await expect(save).toHaveCount(0);

  await (
    await openMore(page, "Win prizes and grow your profile")
  )
    .getByRole("menuitem", { name: "Move up" })
    .click();
  await expect(cardRows(page).nth(2)).toContainText("Win prizes");
  await points.uncheck();
  expect(await published(page)).toEqual(SHIPPED);

  await save.click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  expect(await published(page)).toEqual(["join", "quests", "prizes"]);
  await page.reload();
  await expect(points).not.toBeChecked();

  await (await openPageMenu(page)).getByRole("menuitem", { name: "Undo the last change" }).click();
  await expect(page.getByText("Went back to the earlier version.")).toBeVisible();
  expect(await published(page)).toEqual(SHIPPED);
  await expectNoSidewaysScroll(page);
});

test("the last card shown cannot be hidden: it has a lock until another one shows", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "the intro is one document for the platform");
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/intro");
  await expect(cardRows(page)).toHaveCount(4);

  const locked = cardRows(page).filter({ has: page.getByRole("img", { name: "Always shown" }) });
  for (const card of ["Join an event", "Complete quests", "Earn points and climb the ranking"]) {
    await expect(locked).toHaveCount(0);
    await page.getByRole("checkbox", { name: `Show ${card}` }).uncheck();
  }
  await expect(locked).toHaveCount(1);
  await expect(locked).toContainText("Win prizes");
  await expect(page.getByRole("checkbox", { name: /^Show / })).toHaveCount(3);

  await page.getByRole("checkbox", { name: "Show Complete quests" }).check();
  await expect(locked).toHaveCount(0);
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("checkbox", { name: "Show Join an event" })).toBeChecked();
  expect(await published(page)).toEqual(SHIPPED);
});

test("in Arabic the page reads right to left and a card moves, saves and goes back", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "the intro is one document for the platform");
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/intro");
  await expect(page.getByRole("heading", { name: "بطاقات التعريف", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(cardRows(page)).toHaveCount(4);

  await (
    await openMore(page, "انضم إلى فعالية")
  )
    .getByRole("menuitem", { name: "نقل لأسفل" })
    .click();
  await page.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(page.getByText("حُفظت", { exact: true })).toBeVisible();
  expect(await published(page)).toEqual(["quests", "join", "points", "prizes"]);

  // The way back stands in the message, right after the save.
  await page.getByRole("button", { name: "تراجع", exact: true }).click();
  await expect(page.getByText("عدنا إلى ما قبل التغيير.")).toBeVisible();
  expect(await published(page)).toEqual(SHIPPED);
  await expectNoSidewaysScroll(page);
});

test("cards a colleague arranged meanwhile are not saved over, and not taken back", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "the intro is one document for the platform");
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/intro");
  await expect(cardRows(page)).toHaveCount(4);
  const hiddenNow = async () =>
    (await heldBy<{ hidden: string[] }>(page, "/catalog/player-intro")).hidden;
  const theirs = (hidden: readonly string[]) =>
    colleague(page, "PUT", "/catalog/player-intro", { order: SHIPPED, hidden });
  putBack = () => theirs([]);
  const save = page.getByRole("button", { name: "Save", exact: true });
  const join = page.getByRole("checkbox", { name: "Show Join an event" });

  await join.uncheck();
  await theirs(["points"]);
  await save.click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(join).not.toBeChecked();
  expect(await hiddenNow()).toEqual(["points"]);
  await save.click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  expect(await hiddenNow()).toEqual(["join"]);

  await theirs(["quests"]);
  await (await openPageMenu(page)).getByRole("menuitem", { name: "Undo the last change" }).click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  expect(await hiddenNow()).toEqual(["quests"]);
  await expect(page.getByRole("checkbox", { name: "Show Complete quests" })).not.toBeChecked();
});
