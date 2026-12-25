import { expect, test, type Locator } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";

/** Our words over the browser's own field. */
const wordsOver = (field: Locator): Locator => field.locator("xpath=..").locator("[data-face]");

/** The day and the month are the same number, so the order a browser writes them in does not matter. */
const WHOLE = "111120301111a";

test("a date is typed as the browser writes it, and stands in our words once the field is left", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "phone",
    "with a touch screen a bare browser field takes no typed date either, only its calendar's",
  );
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const base = page.url().replace("/quests", "").replace("/ar/", "/en/");
  await page.goto(`${base}/sessions`);
  await page.getByRole("button", { name: "Add a session" }).first().click();
  const drawer = page.getByRole("dialog", { name: "Add a session" });
  const starts = drawer.getByLabel("Starts");
  const words = wordsOver(starts);
  const leave = () => drawer.getByLabel("Title in English").focus();

  await starts.fill("");
  await expect(words).toHaveText("Choose");
  // The year takes four digits, so the hour typed right after it is the hour.
  await starts.pressSequentially(WHOLE);
  await expect(words).toBeHidden();
  await expect(starts).toHaveValue("2030-11-11T11:11");
  await leave();
  await expect(words).toHaveText("Mon, 11 Nov 2030 · 11:11");
  await expect(words).toBeVisible();

  // 26 is the year 26. In our words it would look right, so what was typed stays in sight, and the field says so.
  await starts.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("26");
  await leave();
  await expect(starts).toHaveValue("0026-11-11T11:11");
  await expect(words).toBeHidden();
  await expect(drawer.getByText("The start time isn't valid.")).toBeVisible();

  // Half a date is none, and stays in sight too.
  await starts.fill("");
  await starts.pressSequentially("11");
  await leave();
  await expect(starts).toHaveValue("");
  await expect(words).toBeHidden();
});

test("a press in a date field opens the calendar, whose date stands in our words; one on the label only leads into it", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const base = page.url().replace("/quests", "").replace("/ar/", "/en/");
  await page.goto(`${base}/sessions?new=1`);
  const drawer = page.getByRole("dialog", { name: "Add a session" });
  const starts = drawer.getByLabel("Starts");
  await expect(starts).toBeVisible();
  // The calendar belongs to the browser and is not part of the page: the calls are counted instead.
  await page.evaluate(() => {
    HTMLInputElement.prototype.showPicker = function () {
      document.body.dataset["pickers"] = String(Number(document.body.dataset["pickers"] ?? 0) + 1);
    };
  });
  const opened = () => page.evaluate(() => Number(document.body.dataset["pickers"] ?? 0));

  await drawer.getByText("Starts", { exact: true }).click();
  await expect(starts).toBeFocused();
  expect(await opened(), "after a press on the label").toBe(0);
  await starts.click();
  expect(await opened(), "after a press in the field").toBe(1);
  await starts.fill("2030-11-11T11:11");
  await expect(wordsOver(starts)).toHaveText("Mon, 11 Nov 2030 · 11:11");
  await expect(wordsOver(starts)).toBeVisible();
});
