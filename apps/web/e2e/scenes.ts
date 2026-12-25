import { expect, type Locator, type Page } from "@playwright/test";
import { MESSAGES, type Language, type MessageKey } from "@questify/shared";

/** One full round of the big screen: every scene an event has from the start for 15 seconds, and the reads between. */
export const ROUND = { timeout: 80_000 } as const;

/** The list of scenes on an event's Big screen page. */
export const sceneList = (page: Page, language: Language): Locator =>
  page.getByRole("list", { name: MESSAGES["bigScreen.scenes"][language] });

/** Does `act` and waits until the server has kept the list: every switch and every move saves by itself. */
export async function keeping(page: Page, act: () => Promise<void>): Promise<void> {
  const kept = page.waitForResponse(
    (answer) => answer.request().method() === "PUT" && answer.url().endsWith("/big-screen"),
  );
  await act();
  expect((await kept).status()).toBe(200);
}

/** Moves a scene past the one that shows before it, through the menu of its row. */
export async function moveSceneUp(
  page: Page,
  language: Language,
  scene: MessageKey,
): Promise<void> {
  const more = MESSAGES["studio.row.moreFor"][language];
  await page
    .getByRole("button", { name: more.replace("{title}", MESSAGES[scene][language]) })
    .click();
  const up = page.getByRole("menuitem", { name: MESSAGES["venue.scene.up"][language] });
  await keeping(page, () => up.click());
}

/** Switches every scene off, so the screen has only what the test is about. */
export async function showNoScene(page: Page, language: Language): Promise<void> {
  const showing = sceneList(page, language).getByRole("checkbox", { checked: true });
  await expect(showing.first()).toBeVisible();
  for (let left = await showing.count(); left > 0; left -= 1) {
    await keeping(page, () => showing.first().click());
    await expect(showing).toHaveCount(left - 1);
  }
}
