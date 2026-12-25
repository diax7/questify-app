import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";

/** A whole app starts in the phone, which takes a busy machine longer than a page does. */
const STARTS = { timeout: 60_000 };

/** The live phone: the player app itself, in a page that can only draw (ADR-864). */
export const phoneStand = (page: Page): Locator =>
  page.getByRole("region", { name: /^(The app|التطبيق)$/ });

/** The way to the phone on a window that has no room for it beside the form. */
export const previewButton = (page: Page): Locator =>
  page.getByRole("button", { name: /^(Preview|معاينة)$/ });

/** The app in the phone, once it has drawn its first screen. */
export async function appOn(page: Page): Promise<FrameLocator> {
  const stand = phoneStand(page);
  await expect(stand.locator("[data-line=ready]")).toBeVisible(STARTS);
  return stand.frameLocator("iframe");
}

/** Puts the phone away that was opened over the page. */
export async function closePhone(page: Page): Promise<void> {
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^(Close|إغلاق)$/ })
    .click();
  await expect(phoneStand(page)).toHaveCount(0);
}

/** Looks at the app: beside the form, or over the page, where the phone is put away again afterwards. */
export async function onPhone(
  page: Page,
  look: (app: FrameLocator) => Promise<void>,
): Promise<void> {
  const open = previewButton(page);
  await expect(open.or(phoneStand(page))).toBeVisible();
  const over = await open.isVisible();
  if (over) await open.click();
  await look(await appOn(page));
  if (over) await closePhone(page);
}

/** Presses a language key of the phone: on its stand, or over the page, where it is put away again afterwards. */
export async function speak(page: Page, language: "English" | "العربية"): Promise<void> {
  const stand = phoneStand(page);
  const open = previewButton(page);
  if (!(await stand.isVisible())) await expect(open.or(stand)).toBeVisible();
  const over = !(await stand.isVisible());
  if (over) await open.click();
  await stand
    .getByRole("group", { name: /^(Preview language|لغة المعاينة)$/ })
    .getByRole("button", { name: language, exact: true })
    .click();
  if (over) await closePhone(page);
}

/** Checks the names in the app's bar, in their order. */
export async function expectBar(app: FrameLocator, names: readonly string[]): Promise<void> {
  const places = app.getByTestId("dock").getByRole("button");
  await expect
    .poll(() => places.evaluateAll((all) => all.map((place) => place.getAttribute("aria-label"))))
    .toEqual(names);
}

/** The colour "Sky" as a browser writes it. */
export const SKY = "rgb(74, 165, 230)";

/** Whether anything on the phone is painted in this colour. */
export const isPainted = (app: FrameLocator, colour: string): Promise<boolean> =>
  app
    .locator("body")
    .evaluate(
      (body, wanted) =>
        [...body.querySelectorAll("*")].some(
          (part) => getComputedStyle(part).backgroundColor === wanted,
        ),
      colour,
    );
