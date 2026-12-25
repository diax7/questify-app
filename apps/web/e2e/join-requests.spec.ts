import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * Join requests (T-218) on a live event, over the list of players: the owner accepts one and the next takes the focus,
 * declines one and accepts it later from the list, and accepts the rest after a confirmation (the dialog closes at once;
 * the calls of at most 1,000 run, T-501d, and the totals are said with the queue gone), then changes the event's access
 * type after a confirmation naming the effect, in both languages.
 */
test("the owner decides join requests and confirms an access change", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const eventId = /\/events\/([0-9a-f-]{36})\/quests/.exec(page.url())?.[1];
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const [lynx, hare] = [`@lynx_${tag}`, `@hare_${tag}`];
  const control = `http://127.0.0.1:${CONTROL_PORT}`;
  const seeded = await request.post(`${control}/players`, {
    data: {
      eventId,
      usernames: [`lynx_${tag}`, `hare_${tag}`, `wolf_${tag}`, `ibex_${tag}`],
      status: "pending",
    },
  });
  expect(seeded.status()).toBe(204);
  const live = await request.post(`${control}/event-status`, { data: { eventId, status: "live" } });
  expect(live.status()).toBe(204);

  await page.goto(page.url().replace(/\/quests$/, "/players"));
  const said = (text: string) => page.getByRole("status").filter({ hasText: text });
  const requests = page.getByRole("region", { name: "طلبات الانضمام" });
  const waiting = requests.getByRole("listitem");
  await expect(waiting).toHaveCount(4);
  await requests.getByRole("button", { name: `قبول: ${lynx}` }).click();
  await expect(said("قُبل الطلب")).toBeVisible();
  await expect(waiting).toHaveCount(3);
  await expect(waiting.filter({ hasText: lynx })).toHaveCount(0);
  // The next request is one press away.
  await expect(page.locator(":focus")).toHaveAccessibleName(/^قبول: @/);

  await (await openMore(page, hare)).getByRole("menuitem", { name: "رفض" }).click();
  await expect(said("رُفض الطلب")).toBeVisible();
  await expect(waiting).toHaveCount(2);
  const declined = page.getByRole("listitem").filter({ hasText: hare });
  await expect(declined).toContainText("رُفض الطلب");
  await declined.getByRole("button", { name: `قبول: ${hare}` }).click();
  await expect(said("قُبل الطلب")).toBeVisible();
  await expect(declined).not.toContainText("رُفض الطلب");
  await expect(declined.getByRole("link", { name: hare })).toBeFocused();

  await requests.getByRole("button", { name: "قبول الكل" }).click();
  await page
    .getByRole("alertdialog", { name: "قبول كل الطلبات؟" })
    .getByRole("button", { name: "قبول الكل" })
    .click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(said("قُبل: 2. بانتظار القرار: 0.")).toBeVisible();
  await expect(requests).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "اللاعبون", level: 1 })).toBeFocused();

  await page.goto(
    page
      .url()
      .replace(/\/players$/, "/details")
      .replace("/ar/", "/en/"),
  );
  const invited = page.getByRole("radio", { name: "Invited people only" });
  await invited.check();
  await page.getByRole("button", { name: "Save and publish" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("People with the code ask to join and you accept them.");
  await expect(confirm).toContainText("Everyone who already joined stays");
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Save and publish" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Change access" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(invited).toBeChecked();
});
