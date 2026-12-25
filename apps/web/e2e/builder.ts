import { expect, type Page } from "@playwright/test";
import { freshAddress, signUp } from "#e2e/mail.ts";
import { makeEvent } from "#e2e/new-event.ts";

/** The password of every owner `openBuilder` signs up. */
export const BUILDER_PASSWORD = "an organizer's own pass phrase";

/** Signs up as a new organizer's owner, creates a draft event, and opens its quest builder in Arabic. */
export async function openBuilder(page: Page, project: string): Promise<void> {
  page.on("pageerror", (error) => {
    throw error;
  });
  const email = `quests.${project}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@riyadh.test`;
  await freshAddress(page);
  await signUp(page, "Najd Quests Co", email, BUILDER_PASSWORD);
  const { organizerId, eventId } = await makeEvent(page, { ar: "ملتقى نجد" });
  await page.goto(`/ar/organizers/${organizerId}/events/${eventId}/quests`);
  await expect(page.getByRole("heading", { name: "المهام", level: 1 })).toBeVisible();
}
