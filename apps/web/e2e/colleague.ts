import { expect, type Page } from "@playwright/test";
import { WEB_ORIGIN } from "#e2e/paths.ts";

/** What the console says when somebody else changed something first: nothing was sent, and what is typed still stands. */
export const CHANGED_MEANWHILE = "This changed while you worked. Check it and try again.";

/** What the console's server holds right now, read past the open page. */
export async function heldBy<Answer>(page: Page, path: string): Promise<Answer> {
  const answer = await page.request.get(`/v1/admin${path}`);
  expect(answer.ok(), `${path}: ${answer.status()}`).toBe(true);
  return (await answer.json()) as Answer;
}

/** What a colleague changes while a page of the console is open: a call past that page, which knows nothing of it. */
export async function colleague(
  page: Page,
  method: "POST" | "PUT",
  path: string,
  data: object = {},
): Promise<void> {
  const answer = await page.request.fetch(`/v1/admin${path}`, {
    method,
    data,
    headers: { origin: WEB_ORIGIN, "idempotency-key": crypto.randomUUID() },
  });
  expect(answer.ok(), `${method} ${path}: ${await answer.text()}`).toBe(true);
}
