import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { expectFilter, pickFilter } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/** The submissions in sight, in the list of this name. */
const rowsOf = (page: Page, list: string) =>
  page.getByRole("list", { name: list, exact: true }).getByRole("listitem");

/**
 * Submissions (T-301) on a live event, in Arabic: the owner opens the first one and approves it, the drawer turns to the
 * next by itself, which is rejected only after giving a reason, here a usual one with one press; both stand under Reviewed,
 * and the approved one is removed with a reason in the owner's own words.
 */
test("the owner reviews one submission after the other, and removes one", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const eventId = /\/events\/([0-9a-f-]{36})\/quests/.exec(page.url())?.[1];
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const falcon = `@falcon_${tag}`;
  const oryx = `@oryx_${tag}`;
  const control = `http://127.0.0.1:${CONTROL_PORT}`;
  const live = await request.post(`${control}/event-status`, { data: { eventId, status: "live" } });
  expect(live.status()).toBe(204);
  const seeded = await request.post(`${control}/submitted`, {
    data: {
      eventId,
      usernames: [`falcon_${tag}`, `oryx_${tag}`],
      texts: ["بنينا روبوتًا يرتب الكتب", "لا شيء"],
    },
  });
  expect(seeded.status()).toBe(204);

  await page.goto(page.url().replace(/\/quests$/, "/submissions"));
  await expect(page.getByRole("heading", { name: "الإجابات", level: 1 })).toBeVisible();
  await expectFilter(page, "بانتظار المراجعة");
  const waiting = rowsOf(page, "بانتظار المراجعة");
  await expect(waiting).toHaveCount(2);
  await expect(waiting.filter({ hasText: falcon })).toContainText("بنينا روبوتًا يرتب الكتب");

  await page.getByRole("button", { name: `مراجعة: ${falcon}` }).click();
  const first = page.getByRole("dialog", { name: falcon });
  await expect(first).toContainText("بنينا روبوتًا يرتب الكتب");
  await first.getByRole("button", { name: "قبول", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "قُبلت الإجابة" })).toBeVisible();
  // The same drawer goes on to the next one, and its name is read out as when it was opened.
  const second = page.getByRole("dialog", { name: oryx });
  await expect(second).toContainText("لا شيء");
  await expect(second.getByRole("heading", { name: oryx })).toBeFocused();

  await second.getByRole("button", { name: "رفض", exact: true }).click();
  const why = page.getByRole("alertdialog", { name: "رفض الإجابة؟" });
  // This quest takes no other answer afterwards.
  await expect(why).toContainText("الرفض نهائي");
  await why.getByRole("button", { name: "رفض", exact: true }).click();
  await expect(why.getByText("اكتب السبب")).toBeVisible();
  // A usual reason is one press: it stands in the field to be read or changed, and is sent with its key.
  await why.getByRole("button", { name: "غير واضحة", exact: true }).click();
  await expect(why.getByText("اكتب السبب")).toHaveCount(0);
  await expect(why.getByRole("textbox", { name: "السبب" })).toHaveValue("غير واضحة");
  const sent = page.waitForRequest(/\/submissions\/\d+\/review$/);
  await why.getByRole("button", { name: "رفض", exact: true }).click();
  expect((await sent).postDataJSON()).toEqual({
    decision: "reject",
    reason: "غير واضحة",
    reasonKey: "unclear",
  });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "رُفضت الإجابة" })).toBeVisible();
  await expect(page.getByText("لا شيء بانتظارك")).toBeVisible();
  await expect(page.getByRole("heading", { name: "الإجابات", level: 1 })).toBeFocused();

  await pickFilter(page, "رُوجعت");
  const reviewed = rowsOf(page, "رُوجعت");
  await expect(reviewed).toHaveCount(2);
  await expect(reviewed.filter({ hasText: oryx })).toContainText("مرفوضة");
  await page.getByRole("link", { name: oryx }).click();
  await expect(second).toContainText("السبب: غير واضحة");
  await second.getByRole("button", { name: "إغلاق", exact: true }).click();
  await expect(second).toHaveCount(0);

  await expect(reviewed.filter({ hasText: falcon })).toContainText("مقبولة");
  await page.getByRole("link", { name: falcon }).click();
  await first.getByRole("button", { name: /^إجراءات أخرى/ }).click();
  await page.getByRole("menuitem", { name: "إزالة الإجابة ونقاطها" }).click();
  const remove = page.getByRole("alertdialog", { name: "إزالة الإجابة؟" });
  await remove.getByRole("textbox", { name: "السبب" }).fill("منقولة من الإنترنت");
  await remove.getByRole("button", { name: "إزالة", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "أُزيلت الإجابة" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(reviewed.filter({ hasText: falcon })).toContainText("أُزيلت");
  await page.getByRole("link", { name: falcon }).click();
  await expect(first).toContainText("السبب: منقولة من الإنترنت");
});

const AUTO = "مقبولة تلقائيًا";

/**
 * "Mark these as read" is optimistic: the rows leave the list while the server is still answering, with the button
 * busy, and come back with the problem if it refuses. The auto-approved queue is answered by the test, since the
 * test server has no way to make one.
 */
test("marking auto-approved submissions as read shows at once and rolls back on a refusal", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const queue = /\/submissions\?filter=unseen/;
  let unseen = [seenRow("a"), seenRow("b")];
  await page.route(queue, (route) =>
    route.fulfill({ json: { submissions: unseen, nextCursor: null } }),
  );
  // The server's two answers to "seen", given by the test when it chooses; the first is a refusal, the second agrees.
  const answers: Array<(status: number) => void> = [];
  const statuses = [0, 1].map(
    (index) =>
      new Promise<number>((resolve) => {
        answers[index] = resolve;
      }),
  );
  let asks = 0;
  await page.route(/\/submissions\/seen$/, async (route) => {
    const status = (await statuses[asks++]) ?? 500;
    if (status === 204) {
      unseen = [];
      await route.fulfill({ status });
    } else {
      await route.fulfill({ status, json: { code: "internal" } });
    }
  });

  await page.goto(page.url().replace(/\/quests$/, "/submissions"));
  await pickFilter(page, AUTO);
  const items = rowsOf(page, AUTO);
  await expect(items).toHaveCount(2);

  const mark = page.getByRole("button", { name: "اعتبار الظاهر مقروءًا" });
  await mark.click();
  await expect(items).toHaveCount(0);
  await expect(mark).toHaveAttribute("aria-busy", "true");
  answers[0]?.(503);
  await expect(items).toHaveCount(2);
  await expect(page.getByRole("alert").filter({ hasText: "حاول مرة أخرى" })).toBeVisible();
  await expect(mark).toBeFocused();

  await mark.click();
  await expect(items).toHaveCount(0);
  answers[1]?.(204);
  await expect(page.getByRole("status").filter({ hasText: "عُدّت مقروءة" })).toBeVisible();
  await expect(page.getByText("لا شيء بانتظارك")).toBeVisible();
  await expect(mark).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "الإجابات", level: 1 })).toBeFocused();
});

/** A read mark that is refused after another list was opened never puts its rows under that one. */
test("a refused read mark leaves the list that was opened meanwhile alone", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await page.route(/\/submissions\?filter=unseen/, (route) =>
    route.fulfill({ json: { submissions: [seenRow("a"), seenRow("b")], nextCursor: null } }),
  );
  const answers: Array<(status: number) => void> = [];
  const refused = new Promise<number>((resolve) => {
    answers[0] = resolve;
  });
  await page.route(/\/submissions\/seen$/, async (route) => {
    await route.fulfill({ status: await refused, json: { code: "internal" } });
  });

  await page.goto(page.url().replace(/\/quests$/, "/submissions"));
  await pickFilter(page, AUTO);
  const items = rowsOf(page, AUTO);
  await expect(items).toHaveCount(2);
  await page.getByRole("button", { name: "اعتبار الظاهر مقروءًا" }).click();
  await expect(items).toHaveCount(0);

  await pickFilter(page, "بانتظار المراجعة");
  await expect(page.getByText("لا شيء بانتظارك")).toBeVisible();
  answers[0]?.(503);
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
  await expect(page.getByText("@sam_a")).toHaveCount(0);
  await expect(page.getByText("لا شيء بانتظارك")).toBeVisible();

  await pickFilter(page, AUTO);
  await expect(items).toHaveCount(2);
});

/** One auto-approved submission as the queue lists it. */
function seenRow(id: string) {
  return {
    id,
    questId: "q",
    questTitle: { ar: "مهمة", en: "Quest" },
    enrollmentId: "e",
    username: `sam_${id}`,
    avatar: "fox",
    text: "نص",
    points: 5,
    status: "approved",
    auto: true,
    marked: false,
    reason: null,
    reasonSystem: false,
    createdAt: "2030-11-01T10:00:00Z",
    reviewedAt: null,
    seenAt: null,
  };
}
