import { expect, test, type Page } from "@playwright/test";
import type { TeamSponsor } from "@questify/shared";
import { openBuilder } from "#e2e/builder.ts";
import { WEB_ORIGIN } from "#e2e/paths.ts";

const row = (page: Page, name: string) => page.getByRole("listitem").filter({ hasText: name });

/** Opens the menu of a row and presses one of its items. */
async function choose(page: Page, name: string, item: string) {
  await page.getByRole("button", { name: `More actions: ${name}` }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

/** Somebody else on the team gives the only sponsor another booth: the page hears nothing of it. */
async function colleagueMoves(page: Page, base: string, booth: string) {
  const path = `${new URL(base).pathname.replace("/en/", "/v1/")}/sponsors`;
  const read = await page.request.get(path);
  const [sponsor] = ((await read.json()) as { sponsors: TeamSponsor[] }).sponsors;
  if (sponsor === undefined) throw new Error("the event has no sponsor");
  const { id, nameAr, nameEn, tier } = sponsor;
  const answer = await page.request.put(`${path}/${id}`, {
    data: { nameAr, nameEn, tier, booth },
    headers: { origin: WEB_ORIGIN, "idempotency-key": crypto.randomUUID() },
  });
  expect(answer.ok()).toBe(true);
}

test("adds a sponsor with what it presents, moves it to another tier, shows it on the quests and a souvenir, and deletes it, in English and in Arabic", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const base = page.url().replace("/quests", "").replace("/ar/", "/en/");
  await page.goto(base + "/sponsors");
  await expect(page.getByRole("heading", { name: "Sponsors", level: 1 })).toBeVisible();
  await expect(page.getByText("No sponsors yet")).toBeVisible();

  await page.getByRole("button", { name: "Add a sponsor" }).first().click();
  const added = page.getByRole("dialog", { name: "Add a sponsor" });
  await added.getByRole("button", { name: "Add a sponsor" }).click();
  await expect(added.getByText("Write it in Arabic or English.")).toBeVisible();
  await expect(added.getByLabel("Name in English", { exact: true })).toBeFocused();
  await added.getByLabel("Name in English", { exact: true }).fill("Acme Dates");
  await added.getByLabel("Name in Arabic", { exact: true }).fill("تمور أكمي");
  await expect(added.getByRole("radio", { name: "Gold" })).toBeChecked();
  await added.getByLabel("Booth", { exact: true }).fill("B14");
  await added.getByLabel("Add what they present").selectOption({ label: "General" });
  await added.getByRole("button", { name: "Add", exact: true }).click();
  await expect(added.getByRole("button", { name: "Remove General" })).toBeVisible();
  await added.getByRole("button", { name: "Add a sponsor" }).click();
  await expect(added).toBeHidden();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(
    row(page, "Acme Dates").getByRole("link", { name: "Category · General" }),
  ).toHaveAttribute("href", /\/quests\?stage=/);
  await expect(row(page, "Acme Dates")).toContainText("Booth B14");

  const tiers = page.getByRole("list", { name: "Sponsors" });
  await expect(tiers).toContainText(/Gold.*Acme Dates.*Silver/s);
  await choose(page, "Acme Dates", "Move down: Silver");
  await expect(tiers).toContainText(/Silver.*Acme Dates.*Bronze/s);
  await expect(page.getByRole("button", { name: "More actions: Acme Dates" })).toBeFocused();
  await page.reload();
  await expect(tiers).toContainText(/Silver.*Acme Dates.*Bronze/s);
  // What a colleague has changed since the page was read goes along.
  await colleagueMoves(page, base, "C7");
  await choose(page, "Acme Dates", "Move up: Gold");
  await expect(tiers).toContainText(/Gold.*Acme Dates.*Silver/s);
  await expect(row(page, "Acme Dates")).toContainText("Booth C7");

  await page.goto(base + "/souvenirs");
  await page.getByRole("button", { name: "Add a souvenir" }).first().click();
  const souvenirForm = page.getByRole("dialog", { name: "New souvenir" });
  await souvenirForm.getByLabel("Name in Arabic").fill("تذكار الرعاة");
  await souvenirForm.getByLabel("Name in English").fill("Sponsor souvenir");
  await souvenirForm.getByRole("button", { name: "Add a souvenir" }).click();
  await expect(row(page, "Sponsor souvenir")).toBeVisible();
  await expect(row(page, "Sponsor souvenir")).not.toContainText("Presented by");

  await page.goto(base + "/sponsors");
  await page.getByRole("link", { name: "Acme Dates" }).click();
  const drawer = page.getByRole("dialog", { name: "Acme Dates" });
  // What is chosen is saved without "Add" too.
  await drawer.getByLabel("Add what they present").selectOption({ label: "Sponsor souvenir" });
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(row(page, "Acme Dates")).toContainText("Category · General +1");
  await page.goto(base + "/souvenirs");
  await expect(row(page, "Sponsor souvenir")).toContainText("Presented by Acme Dates");
  await page.goto(base + "/quests");
  await expect(row(page, "General").first()).toContainText("Presented by Acme Dates");

  await page.goto(base.replace("/en/", "/ar/") + "/sponsors");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "الرعاة", level: 1 })).toBeVisible();
  await expect(row(page, "تمور أكمي")).toContainText("جناح C7");

  await page.goto(base + "/sponsors");
  await choose(page, "Acme Dates", "Delete");
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("Acme Dates");
  await expect(question).toContainText("General");
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No sponsors yet")).toBeVisible();
});

test("a sponsor's booth is put on the map from its row, and leads to its pin from then on", async ({
  page,
}, info) => {
  await openBuilder(page, info.project.name);
  const base = page.url().replace("/quests", "").replace("/ar/", "/en/");
  await page.goto(base + "/sponsors");
  await page.getByRole("button", { name: "Add a sponsor" }).first().click();
  const added = page.getByRole("dialog", { name: "Add a sponsor" });
  await added.getByLabel("Name in English", { exact: true }).fill("Acme Dates");
  await added.getByLabel("Booth", { exact: true }).fill("B14");
  await added.getByRole("button", { name: "Add a sponsor" }).click();
  await expect(added).toBeHidden();
  await expect(row(page, "Acme Dates")).toContainText("Booth B14");
  // An event without a map has no place for it yet.
  const place = page.getByRole("link", { name: "Place on the map: Acme Dates" });
  await expect(place).toHaveCount(0);

  await page.goto(base + "/maps");
  await page.getByRole("button", { name: "Add a map" }).first().click();
  const newMap = page.getByRole("dialog", { name: "Add a map" });
  await newMap.getByLabel("Name in English").fill("Floor 1");
  await newMap.getByRole("button", { name: "Add a map" }).click();
  await expect(newMap).toBeHidden();

  await page.goto(base + "/sponsors");
  await place.click();
  const floor = page.getByRole("group", { name: "Map board: Floor 1" });
  await expect(floor.getByRole("button", { name: "Put Acme Dates on the map" })).toBeVisible();
  await floor.click({ position: { x: 120, y: 90 } });
  const pin = floor.getByRole("button", { name: "Acme Dates, Booth" });
  await expect(pin).toBeVisible();

  await page.goto(base + "/sponsors");
  await row(page, "Acme Dates").getByRole("link", { name: "Booth B14" }).click();
  await expect(page.getByRole("button", { name: "Pins 1" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(pin).toHaveAttribute("aria-current", "true");
});
