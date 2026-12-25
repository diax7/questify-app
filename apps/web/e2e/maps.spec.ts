import { expect, test, type Locator, type Page } from "@playwright/test";
import type { TeamMap } from "@questify/shared";
import { openBuilder } from "#e2e/builder.ts";
import { WEB_ORIGIN } from "#e2e/paths.ts";

/** The map somebody looks at, by its name. */
/** The page's own board: an open pin's drawer has a small one of the same map after it. */
const boardOf = (page: Page, name: string) =>
  page.getByRole("group", { name: `Map board: ${name}` }).first();

/** Presses one of the lines behind a "⋯" button. */
async function choose(where: Page | Locator, button: string, item: string) {
  await where.getByRole("button", { name: button }).click();
  await where.getByRole("menuitem", { name: item }).click();
}

/** Keeps whoever waits for it until somebody opens it. */
function gate() {
  const way: { open: () => void } = { open: () => undefined };
  const opened = new Promise<void>((resolve) => {
    way.open = resolve;
  });
  return { opened, open: () => way.open() };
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
  await expect(newMap.getByText("Write it in Arabic or English.")).toBeVisible();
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
  await expect(newPin.getByText("Write it in Arabic or English.")).toBeVisible();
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
  const prayer = floor.getByRole("button", { name: "Prayer room, Service" });
  await expect(prayer).toBeFocused();
  await expect(page.getByRole("button", { name: "Pins 2" })).toBeVisible();

  // "Add a pin" has the same things, and what is chosen there is put down by a press on the map.
  await choose(page, "Add a pin", "First aid");
  await floor.click({ position: { x: 240, y: 60 } });
  await expect(floor.getByRole("button", { name: "First aid, Service" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pins 3" })).toBeVisible();

  // The list of the pins and the map share one choice, whichever of them it is made on.
  await page.getByRole("button", { name: "Pins 3" }).click();
  const names = page.getByRole("region", { name: "Pins" });
  await names.getByRole("button", { name: "Booth 12, Booth" }).click();
  await expect(booth).toHaveAttribute("aria-current", "true");
  await prayer.click();
  await expect(booth).not.toHaveAttribute("aria-current");
  await expect(names.getByRole("button", { name: "Prayer room, Service" })).toHaveAttribute(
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

test("takes back the pin that was put last, and moves a pin without losing what a colleague has written", async ({
  page,
}, info) => {
  await openBuilder(page, info.project.name);
  const base = page.url().replace("/quests", "").replace("/ar/", "/en/");
  const api = `${new URL(base).pathname.replace("/en/", "/v1/")}/maps`;
  /** Somebody else on the team changes something: this page hears nothing of it. */
  const colleague = async <T>(method: string, path: string, data?: object): Promise<T> => {
    const answer = await page.request.fetch(`${api}${path}`, {
      method,
      ...(data === undefined ? {} : { data }),
      headers: { origin: WEB_ORIGIN, "idempotency-key": crypto.randomUUID() },
    });
    expect(answer.ok(), `${method} ${path}`).toBe(true);
    return (await answer.json()) as T;
  };
  const { id } = await colleague<TeamMap>("POST", "", { nameAr: null, nameEn: "Floor 1" });
  await page.goto(base + "/maps");
  const floor = boardOf(page, "Floor 1");

  // The second is put before the server has answered about the first: that answer offers no way back any more.
  const [first, second, third] = [gate(), gate(), gate()];
  const waits = [first, second];
  await page.route("**/pins", async (route) => {
    await waits.shift()?.opened;
    await route.continue();
  });
  const put = async (name: string, x: number) => {
    await choose(page, "Add a pin", name);
    await floor.click({ position: { x, y: 60 } });
  };
  const undo = page.getByRole("button", { name: "Undo" });
  await put("First aid", 80);
  await put("Toilets", 240);
  first.open();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(undo).toHaveCount(0);
  second.open();
  await undo.click();
  await expect(page.getByRole("button", { name: "Pins 1" })).toBeVisible();
  await expect(floor.getByRole("button", { name: "Toilets, Service" })).toHaveCount(0);
  // One that is offered goes with the next press.
  await put("Toilets", 240);
  await expect(undo).toBeVisible();
  waits.push(third);
  await put("Prayer room", 160);
  await expect(undo).toHaveCount(0);
  third.open();
  await undo.click();
  await expect(floor.getByRole("button", { name: "Prayer room, Service" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pins 2" })).toBeVisible();

  // What the page reads by its own clock waits while a colleague is at work: it is the move that has to find that out.
  let reads = Promise.resolve();
  await page.route("**/maps", async (route) => {
    if (route.request().headers()["x-questify-background"] !== undefined) {
      await reads;
    }
    await route.continue();
  });
  const moveAfter = async (work: () => Promise<unknown>, pin: Locator) => {
    const moved = gate();
    reads = moved.opened;
    await work();
    const sent = page.waitForRequest((request) => request.method() === "PUT");
    await pin.focus();
    await page.keyboard.press("Shift+ArrowRight");
    await sent;
    moved.open();
  };
  const { maps: now } = await colleague<{ maps: TeamMap[] }>("GET", "");
  const pin = now[0]?.pins[0];
  if (pin === undefined) throw new Error("the pin is not on the map");
  const path = `/${id}/pins/${pin.id}`;
  const tent = { kind: pin.kind, amenity: pin.amenity, nameEn: "Aid tent", x: pin.x, y: pin.y };
  const aid = floor.getByRole("button", { name: "First aid, Service" });
  await moveAfter(() => colleague("PUT", path, tent), aid);
  const renamed = floor.getByRole("button", { name: "Aid tent, Service" });
  await expect(renamed).toBeVisible();

  await moveAfter(() => colleague("DELETE", path), renamed);
  await expect(page.getByRole("alert").getByText("We couldn't find that.")).toBeVisible();
  await expect(renamed).toHaveCount(0);
});
