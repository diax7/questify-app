import { expect, type Page } from "@playwright/test";
import { MESSAGES, type Language } from "@questify/shared";

/** The code a station, a kiosk or a big screen shows until it is paired. */
export const PAIRING = /[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{4}/;

/** The language of an event's page, from its address. */
const languageOf = (url: string): Language => (url.includes("/en/") ? "en" : "ar");

/** The code this device shows now. */
export async function codeOn(device: Page): Promise<string> {
  const code = (await device.getByText(PAIRING).textContent()) ?? "";
  expect(code).toMatch(PAIRING);
  return code;
}

/** Pairs the device that shows `code` on the event's Devices page; a station and a kiosk get the quest of this title. */
export async function pairDevice(
  page: Page,
  eventUrl: string,
  { code, name, quest }: Readonly<{ code: string; name: string; quest?: string }>,
): Promise<void> {
  const language = languageOf(eventUrl);
  const pair = MESSAGES["devices.pair"][language];
  await page.goto(`${eventUrl}/devices`);
  await page.getByRole("button", { name: pair }).first().click();
  const drawer = page.getByRole("dialog", { name: pair });
  await drawer.getByLabel(MESSAGES["devices.code"][language]).fill(code);
  await drawer.getByRole("button", { name: MESSAGES["devices.check"][language] }).click();
  if (quest !== undefined) {
    await drawer.getByRole("combobox").selectOption({ label: quest });
  }
  await drawer.getByRole("textbox", { name: MESSAGES["devices.label"][language] }).fill(name);
  const go = { name: MESSAGES["devices.confirm"][language], exact: true };
  await drawer.getByRole("button", go).click();
  await expect(page.getByText(MESSAGES["devices.done"][language])).toBeVisible();
}

/** Takes a device off the event through the menu of its row on the open Devices page. */
export async function unpairDevice(page: Page, name: string): Promise<void> {
  const language = languageOf(page.url());
  const unpair = MESSAGES["devices.revoke"][language];
  const more = MESSAGES["studio.row.moreFor"][language].replace("{title}", name);
  await page.getByRole("button", { name: more }).click();
  await page.getByRole("menuitem", { name: unpair }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: unpair }).click();
  // It leaves the paired ones for the closed line under them, which counts it and opens to it.
  await expect(page.getByRole("listitem").filter({ hasText: name })).toHaveCount(0);
  await page.getByRole("button", { name: MESSAGES["liveOps.unpaired"][language] }).click();
  await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
}
