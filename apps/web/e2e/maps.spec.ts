import { expect, test, type Locator, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";

/** The map somebody looks at, by its name. */
const boardOf = (page: Page, name: string) =>
  page.getByRole("group", { name: `Map board: ${name}` });

/** Presses one of the lines behind a "⋯" button. */
async function choose(where: Page | Locator, button: string, item: string) {
  await where.getByRole("button", { name: button }).click();
  await where.getByRole("menuitem", { name: item }).click();
}

const maps = (page: Page) => page.getByRole("navigation", { name: "Maps" }).getByRole("button");

test("adds, renames, orders and deletes maps and puts pins on them by hand and by the keyboard, in English and in Arabic", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const base = page.url().replace("/quests", "").replace("/ar/", "/en/");
  await page.goto(base + "/maps");
  await expect(page.getByRole("heading", { name: "Maps", level: 1 })).toBeVisible();
  await expect(page.getByText("No maps yet")).toBeVisible();

  await page.getByRole("button", { name: "Add a map" }).first().click();
  const newMap = page.getByRole("dialog", { name: "Add a map" });
  await newMap.getByRole("button", { name: "Add a map" }).click();
  await expect(newMap.getByText("Write a name in at least one language.")).toBeVisible();
  await expect(newMap.getByLabel("Name in English")).toBeFocused();
  await newMap.getByLabel("Name in English").fill("Floor 1");
  await newMap.getByLabel("Name in Arabic").fill("الطابق الأول");
  await newMap.getByRole("button", { name: "Add a map" }).click();
  await expect(newMap).toBeHidden();
  await expect(page.getByText("Pins 0")).toBeVisible();

  // A press on an empty place of the map starts a pin there.
  const floor = boardOf(page, "Floor 1");
  await floor.click({ position: { x: 80, y: 60 } });
  const newPin = page.getByRole("dialog", { name: "Add a pin" });
  await newPin.getByRole("button", { name: "Add a pin" }).click();
  await expect(newPin.getByText("Write a name in at least one language.")).toBeVisible();
  await newPin.getByLabel("Pin name in English").fill("Booth 12");
  await newPin.getByRole("button", { name: "Add a pin" }).click();
  await expect(newPin).toBeHidden();
  const booth = floor.getByRole("button", { name: "Booth 12, Booth" });
  await expect(booth).toBeVisible();

  // It is carried to another place, and "Undo" puts it back.
  const before = await booth.boundingBox();
  if (before === null) throw new Error("the pin is not on the screen");
  const [x, y] = [before.x + before.width / 2, before.y + before.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 90, y + 40, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  expect((await booth.boundingBox())?.x).toBeGreaterThan(before.x + 60);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect
    .poll(async () => Math.round((await booth.boundingBox())?.x ?? 0))
    .toBe(Math.round(before.x));

  // A service is taken from the list and put with the keyboard alone.
  await page.getByRole("button", { name: "Put Prayer room on the map" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Enter");
  const prayer = floor.getByRole("button", { name: "Prayer room, Amenity" });
  await expect(prayer).toBeFocused();
  await expect(page.getByRole("button", { name: "Pins 2" })).toBeVisible();

  // "Add a pin" has the same things, and what is chosen there is put down by a press on the map.
  await choose(page, "Add a pin", "First aid");
  await floor.click({ position: { x: 240, y: 60 } });
  await expect(floor.getByRole("button", { name: "First aid, Amenity" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pins 3" })).toBeVisible();

  // The list of the pins and the map share one choice, whichever of them it is made on.
  await page.getByRole("button", { name: "Pins 3" }).click();
  const names = page.getByRole("region", { name: "Pins" });
  await names.getByRole("button", { name: "Booth 12, Booth" }).click();
  await expect(booth).toHaveAttribute("aria-current", "true");
  await prayer.click();
  await expect(booth).not.toHaveAttribute("aria-current");
  await expect(names.getByRole("button", { name: "Prayer room, Amenity" })).toHaveAttribute(
    "aria-current",
    "true",
  );
  await names.getByRole("button", { name: "Edit" }).click();
  const drawer = page.getByRole("dialog", { name: "Prayer room" });
  await choose(drawer, "More actions", "Delete");
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("The pin leaves the map in the app now.");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(prayer).toBeVisible();
  await choose(drawer, "More actions", "Delete");
  await ask.getByRole("button", { name: "Delete" }).click();
  await expect(prayer).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pins 2" })).toBeVisible();

  await choose(page, "More actions: Floor 1", "Rename");
  const rename = page.getByRole("dialog", { name: "Floor 1" });
  await rename.getByLabel("Name in English").fill("Ground floor");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(boardOf(page, "Ground floor")).toBeVisible();

  await page.getByRole("button", { name: "Add a map" }).first().click();
  await newMap.getByLabel("Name in English").fill("Outdoor area");
  await newMap.getByRole("button", { name: "Add a map" }).click();
  await expect(boardOf(page, "Outdoor area")).toBeVisible();
  await choose(page, "More actions: Outdoor area", "Move earlier");
  await expect(maps(page).first()).toHaveText("Outdoor area");

  await page.goto(base.replace("/en/", "/ar/") + "/maps");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "الخرائط", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "الطابق الأول", exact: true })).toBeVisible();

  await page.goto(base + "/maps");
  await choose(page, "More actions: Outdoor area", "Delete");
  await ask.getByRole("button", { name: "Delete" }).click();
  await expect(boardOf(page, "Outdoor area")).toHaveCount(0);
  await expect(boardOf(page, "Ground floor")).toBeVisible();
});
