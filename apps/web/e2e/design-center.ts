import { expect, type Locator, type Page } from "@playwright/test";
import type { Language } from "@questify/shared";
import { openBuilder } from "#e2e/builder.ts";
import type { Event } from "#e2e/new-event.ts";

/** One new draft event: its ids, and the address of its pages in the language that was asked for. */
export type Draft = Event & Readonly<{ pages: string; api: string }>;

/** Signs up a new organizer with a draft event and opens one of its Design pages. */
export async function openDesign(
  page: Page,
  project: string,
  tab: "design" | "layout" | "texts",
  language: Language = "en",
): Promise<Draft> {
  await openBuilder(page, project);
  const [organizerId = "", eventId = ""] =
    /organizers\/([^/]+)\/events\/([^/]+)/.exec(page.url())?.slice(1) ?? [];
  const path = `/organizers/${organizerId}/events/${eventId}`;
  const pages = `/${language}${path}`;
  await page.goto(`${pages}/${tab}`);
  return { organizerId, eventId, pages, api: `/v1${path}` };
}

/** Save, which is there only while something is unsaved. */
export const saveButton = (page: Page): Locator =>
  page.getByRole("button", { name: /^(Save|حفظ)$/ });

/** Presses Save and waits until the server has everything: the bar goes with the last unsaved edit. */
export async function save(page: Page): Promise<void> {
  await saveButton(page).click();
  await expect(saveButton(page)).toHaveCount(0);
}

/** One of the Layout page's lists by its name. */
export const orderOf = (page: Page, name: string): Locator =>
  page.getByRole("list", { name, exact: true });

/** The row of a list with this name. */
export const rowOf = (list: Locator, name: string): Locator =>
  list.getByRole("listitem").filter({ has: list.page().getByText(name, { exact: true }) });

/** Chooses from the menu behind the "⋯" button of a row, or of the page. */
export async function choose(page: Page, about: string, choice: string): Promise<void> {
  await page.getByRole("button", { name: `More actions: ${about}`, exact: true }).click();
  await page.getByRole("menuitem", { name: choice, exact: true }).click();
}

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}
