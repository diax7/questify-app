import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import {
  expectNoSidewaysScroll,
  openDesign,
  orderOf,
  rowOf,
  save,
  saveButton,
} from "#e2e/design-center.ts";
import { appOn, expectBar, isPainted, onPhone, SKY } from "#e2e/live-phone.ts";
import { openTab } from "#e2e/nav.ts";
import { makeQuest, send } from "#e2e/new-event.ts";

/**
 * How an event looks (T-602, FR-1009, FR-1023, FR-1749, FR-1832, FR-1833): its colour, its coin, how the ranking, the
 * quests and the shop are drawn, and how much light it celebrates with. A style sets all of it in one press, with a way
 * back. The three Design pages share one draft, one phone and one Save, and a feature that is off says so. What the phone
 * may do is proved in preview.spec.ts.
 */

const look = (page: Page, group: string, name: string) =>
  page.getByRole("radiogroup", { name: group }).getByRole("radio", { name, exact: true });
const colour = (page: Page, name: string) =>
  page.getByRole("group", { name: "Color", exact: true }).getByRole("radio", { name });

test("colour, coin, views and celebration wait for one Save, go out together and are kept", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const draft = await openDesign(page, info.project.name, "design");
  // An event without quests has no list that could wear a look.
  await makeQuest(page, draft, { ar: "جولة السوق", en: "Walk the souk" });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Design", level: 1 })).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Color", exact: true }).getByRole("radio"),
  ).toHaveCount(7);
  await expect(colour(page, "Questify green")).toBeChecked();
  await expect(look(page, "Celebration", "Classic")).toBeChecked();
  await expect(saveButton(page)).toHaveCount(0);

  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/v1/") && request.method() !== "GET") {
      writes.push(`${request.method()} ${new URL(request.url()).pathname.replace(draft.api, "")}`);
    }
  });
  await colour(page, "Sky").check();
  await look(page, "Currency icon", "Gem").check();
  await look(page, "Ranking", "Podium").check();
  await page.getByRole("checkbox", { name: "Places only" }).check();
  await look(page, "Quests", "Grid").check();
  // Players see the trail first; the look belongs to the list, so the phone shows that.
  await onPhone(page, async (app) => {
    await expect(app.getByRole("button", { name: "Show trail" })).toBeVisible();
  });
  await look(page, "Shop", "Grid").check();
  await look(page, "Celebration", "Festive").check();
  expect(writes).toEqual([]);
  await save(page);
  expect(writes).toEqual(["PUT /branding", "PUT /terms", "PUT /layout"]);

  await page.reload();
  await expect(colour(page, "Sky")).toBeChecked();
  await expect(look(page, "Currency icon", "Gem")).toBeChecked();
  await expect(look(page, "Ranking", "Podium")).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Places only" })).toBeChecked();
  await expect(look(page, "Quests", "Grid")).toBeChecked();
  await expect(look(page, "Shop", "Grid")).toBeChecked();
  await expect(look(page, "Celebration", "Festive")).toBeChecked();

  await colour(page, "Questify green").check();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(colour(page, "Sky")).toBeChecked();
  await expect(saveButton(page)).toHaveCount(0);
});

test("a style sets everything in one press, and Undo brings back what was there", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openDesign(page, info.project.name, "design");
  const style = (name: string) => page.getByRole("button", { name, exact: true });
  const custom = page.getByText("Custom", { exact: true });
  await expect(style("Lantern night")).toHaveAttribute("aria-pressed", "true");
  await expect(custom).toHaveCount(0);

  await style("Race").click();
  // The way back is there for six seconds, so it is taken first.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(style("Lantern night")).toHaveAttribute("aria-pressed", "true");
  await expect(colour(page, "Questify green")).toBeChecked();
  await expect(look(page, "Celebration", "Classic")).toBeChecked();
  await expect(saveButton(page)).toHaveCount(0);

  await style("Race").click();
  await expect(style("Race")).toHaveAttribute("aria-pressed", "true");
  await expect(style("Lantern night")).toHaveAttribute("aria-pressed", "false");
  await expect(colour(page, "Ember")).toBeChecked();
  await expect(look(page, "Currency icon", "Star")).toBeChecked();
  await expect(look(page, "Ranking", "Podium")).toBeChecked();
  await expect(look(page, "Celebration", "Festive")).toBeChecked();
  await expect(saveButton(page)).toBeVisible();

  // One thing changed by hand is no longer that style, and the heading says so.
  await expect(custom).toHaveCount(0);
  await look(page, "Celebration", "Calm").check();
  await expect(style("Race")).toHaveAttribute("aria-pressed", "false");
  await expect(custom).toBeVisible();
});

test("the last step of a new event saves each look as it is chosen, beside the app that wears it", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const { api, pages } = await openDesign(page, info.project.name, "design");
  const kept: string[] = [];
  page.on("response", (answer) => {
    if (answer.request().method() === "PUT" && answer.ok()) {
      kept.push(new URL(answer.url()).pathname.replace(api, ""));
    }
  });
  await page.goto(`${pages}?step=look`);
  const style = (name: string) => page.getByRole("button", { name, exact: true });
  await expect(style("Lantern night")).toHaveAttribute("aria-pressed", "true");

  await style("Race").click();
  await expect(colour(page, "Ember")).toBeChecked();
  await expect.poll(() => kept).toEqual(["/branding", "/terms", "/layout"]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(style("Lantern night")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => kept).toHaveLength(6);

  await colour(page, "Sky").check();
  await onPhone(page, async (app) => {
    await expect.poll(() => isPainted(app, SKY)).toBe(true);
  });
  await expect.poll(() => kept.at(-1)).toBe("/branding");
  await expect(saveButton(page)).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  await page.reload();
  await expect(colour(page, "Sky")).toBeChecked();
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${pages}$`));
});

test("the last step of a new event can be left while it saves: the last choice is kept, and Undo still works", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const { api, pages } = await openDesign(page, info.project.name, "design");
  const stored = async (): Promise<string | null> => {
    const read = (await (await page.request.get(api)).json()) as {
      event: { branding: { accent: string | null } };
    };
    return read.event.branding.accent;
  };
  const sent: unknown[] = [];
  page.on("request", (request) => {
    if (request.method() !== "PUT" || !request.url().endsWith(`${api}/branding`)) return;
    sent.push((request.postDataJSON() as { accent: unknown }).accent);
  });
  const leave = async (): Promise<void> => {
    await page.getByRole("link", { name: "Continue", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${pages}$`));
  };
  await page.route(`**${api}/branding`, async (route) => {
    await new Promise((done) => setTimeout(done, 2000));
    await route.continue();
  });

  await page.goto(`${pages}?step=look`);
  await colour(page, "Sky").check();
  await colour(page, "Ember").check();
  await leave();
  await expect.poll(stored).toBe("ember");

  await page.goto(`${pages}?step=look`);
  await colour(page, "Rose").check();
  await leave();
  // It is offered once "rose" is kept, and for six seconds, so it is taken before anything else is asked.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(stored).toBe("ember");
  expect(sent).toContain("rose");
});

/** A mark on the app that is running in the phone: another start of it has none. */
const mark = (app: FrameLocator) =>
  app.locator("html").evaluate((root) => root.setAttribute("data-same", ""));

test("the three pages share one draft, one phone and one Save, and leaving them asks", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const { pages } = await openDesign(page, info.project.name, "design");
  const beside = info.project.name === "desktop";
  if (beside) await mark(await appOn(page));
  await colour(page, "Sky").check();

  await openTab(page, "Words");
  await expect(page.getByRole("heading", { name: "Words", level: 1 })).toBeVisible();
  const rewards = page.getByRole("group", { name: "Bar names" }).getByLabel("Rewards (English)");
  await rewards.fill("Prizes");
  await openTab(page, "Layout");
  await expect(rowOf(orderOf(page, "Bottom bar"), "Prizes")).toBeVisible();
  await openTab(page, "Look");
  await expect(colour(page, "Sky")).toBeChecked();
  await onPhone(page, async (app) => {
    await expectBar(app, ["Home", "Quests", "Scan", "Map", "Prizes"]);
    if (beside) await expect(app.locator("html")).toHaveAttribute("data-same", "");
  });

  await page.getByRole("banner").getByRole("link", { name: "Questify" }).first().click();
  const question = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(colour(page, "Sky")).toBeChecked();

  await save(page);
  await page.goto(`${pages}/texts`);
  await expect(rewards).toHaveValue("Prizes");
});

test("a feature that is off says so beside its look, and is on no screen of the phone", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const { api, pages } = await openDesign(page, info.project.name, "design");
  await expect(page.getByRole("link", { name: "Off" })).toHaveCount(0);
  await onPhone(page, (app) => expectBar(app, ["Home", "Quests", "Scan", "Map", "Rewards"]));

  await send(page, "PUT", `${api}/features/shop`, { enabled: false });
  await page.reload();
  const off = page.getByRole("link", { name: "Off" });
  await expect(off).toHaveAttribute("href", `${pages}/features`);
  await onPhone(page, (app) => expectBar(app, ["Home", "Quests", "Scan", "Map"]));

  // The look of a hidden ranking can be chosen all the same; the phone, which has no such screen, stays in its event.
  await send(page, "PUT", `${api}/ranking`, { enabled: false });
  await page.reload();
  await expect(off).toHaveCount(2);
  await look(page, "Ranking", "Podium").check();
  await onPhone(page, (app) => expectBar(app, ["Home", "Quests", "Scan", "Map"]));

  // Whatever the order says: a place in the bar is no way around the switch.
  await page.goto(`${pages}/layout`);
  const rewards = rowOf(orderOf(page, "Bottom bar"), "Rewards");
  await expect(rewards.getByRole("link", { name: "Off" })).toBeVisible();
  await expect(rewards.getByRole("checkbox", { name: "Show Rewards" })).toBeChecked();
});

test("the page reads right to left in Arabic without sideways scrolling", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openDesign(page, info.project.name, "design", "ar");
  await expect(page.getByRole("heading", { name: "التصميم", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: "السباق", exact: true }).click();
  await expect(page.getByRole("radio", { name: "جمري" })).toBeChecked();
  await expect(page.getByRole("button", { name: "حفظ", exact: true })).toBeVisible();
  await onPhone(page, async (app) => {
    await expect(app.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(app.getByText("ملتقى نجد").first()).toBeVisible();
  });
  await expectNoSidewaysScroll(page);
});
