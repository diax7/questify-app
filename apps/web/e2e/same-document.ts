import { expect, type Page } from "@playwright/test";

/** Marks on the open page that a link which changes the page in place leaves alone, and a full load wipes (T-599c). */
const DOCUMENT = "questifyDocumentMarker";
const SHELL = "questifyShellMarker";

/** Writes a mark into the open document; it survives a link that changes the page in place, never a full load. */
export async function markDocument(page: Page): Promise<void> {
  await page.evaluate((name) => Object.assign(window, { [name]: true }), DOCUMENT);
}

/** Marks the top bar's element; it survives while the shell stays mounted, and is new when a layout swaps the shell. */
export async function markShell(page: Page): Promise<void> {
  await page.evaluate(
    (name) => Object.assign(document.querySelector("header") ?? {}, { [name]: true }),
    SHELL,
  );
}

/** Fails when the shell was mounted again: the top bar is not the element marked. */
export async function expectSameShell(page: Page, where: string): Promise<void> {
  const marked = await page.evaluate(
    (name) => Reflect.get(document.querySelector("header") ?? {}, name) === true,
    SHELL,
  );
  expect(marked, `${where}: the shell was mounted again while the page changed`).toBe(true);
}

/** Fails when the document the person is looking at is not the one marked: something loaded the page again. */
export async function expectSameDocument(page: Page, where: string): Promise<void> {
  const marked = await page.evaluate((name) => Reflect.get(window, name) === true, DOCUMENT);
  expect(marked, `${where}: the page was loaded again instead of changing in place`).toBe(true);
}
