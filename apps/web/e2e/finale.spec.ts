import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { codeOn, pairDevice } from "#e2e/devices.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";
import { showNoScene } from "#e2e/scenes.ts";

/**
 * The live finale (T-307b), in Arabic: the owner sets the finale and its last push on the Big screen page, the paired
 * screen counts down on the server's clock, turns to the push when the time comes (the goal's bar, then "not reached"),
 * stays open after the event ends, and shows the winners with a username and an avatar and no score only once the owner
 * confirmed and revealed them on the Prizes and results page: from the last place to the first, who is alone on the screen
 * for a moment before the whole list stands.
 */

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;
const STATUS = { timeout: 20_000 } as const;

async function control(page: Page, path: string, data: object): Promise<void> {
  const answer = await page.request.post(`${CONTROL}${path}`, { data });
  expect(answer.status(), await answer.text()).toBeLessThan(300);
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** The Riyadh wall-clock time `minutes` from now, as a `datetime-local` field takes it. */
const riyadhIn = (minutes: number): string =>
  new Date(Date.now() + minutes * 60_000)
    .toLocaleString("sv-SE", { timeZone: "Asia/Riyadh" })
    .replace(" ", "T")
    .slice(0, 16);

test("sets a finale, counts down, pushes, and shows the winners only after the owner reveals them", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(240_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");
  const eventId = eventUrl.split("/").at(-1) ?? "";
  await control(page, "/event-status", { eventId, status: "live" });
  await control(page, "/big-screen-seed", { eventId });
  const suffix = `${info.project.name}${Date.now() % 1e6}`;
  await control(page, "/scored", {
    eventId,
    usernames: [`sara_${suffix}`, `khalid_${suffix}`],
    points: [150, 90],
  });

  const tv = await browser.newContext();
  const screen = await tv.newPage();
  screen.on("pageerror", (error) => {
    throw error;
  });
  await screen.goto("/ar/screen");
  const code = (await codeOn(screen)).toLowerCase();
  await pairDevice(page, eventUrl, { code, name: "شاشة المسرح" });
  await expect(screen.getByText("أفضل 10")).toBeVisible({ timeout: 20_000 });

  // The owner picks no other scene, sets the finale 40 minutes ahead with the community goal as its last push.
  await page.goto(`${eventUrl}/big-screen`);
  await showNoScene(page, "ar");
  await expect(page.getByRole("heading", { name: "الختام المباشر" })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "تحديد وقت الختام" }).click();
  const form = page.getByRole("dialog", { name: "الختام المباشر" });
  await form.getByLabel("وقت الختام").fill(riyadhIn(40));
  await form.getByLabel("الهدف الختامي (جماعي)").selectOption({ index: 1 });
  await form.getByRole("button", { name: "حفظ الختام" }).click();
  await expect(page.getByText("حُفظ الختام. تُحدَّث الشاشات خلال ثوانٍ.")).toBeVisible();
  await expect(form).toHaveCount(0);
  const finale = page.getByRole("list", { name: "الختام المباشر" });
  const change = finale.getByRole("button", { name: "تعديل" });
  await expect(change).toBeVisible();
  await expect(finale).toContainText("الهدف الختامي: أضيئوا البرج");
  // What is next with the winners stands behind the info button of their row.
  const aboutResults = finale.getByRole("button", { name: "معلومات إضافية: النتائج النهائية" });
  await aboutResults.click();
  await expect(page.getByText("لا تُؤكَّد النتائج قبل نهاية الفعالية")).toBeVisible();

  // The screen counts down in three groups of Western digits, and shows no winner and no goal yet.
  await expect(screen.getByText("يبدأ الختام بعد")).toBeVisible(STATUS);
  await expect(screen.getByRole("timer").locator("span").nth(1)).toHaveText(/^\d{2}$/);
  await expect(screen.getByText("أضيئوا البرج")).toHaveCount(0);
  await expect(screen.getByText("الفائزون")).toHaveCount(0);
  await expectNoSidewaysScroll(screen);

  // Once the time has come the page cannot change the finale any more; the screen turns to the last push.
  await control(page, "/finale-step", { eventId, step: "start" });
  await expect(screen.getByText("الهدف الختامي")).toBeVisible(STATUS);
  await expect(screen.getByText("أضيئوا البرج")).toBeVisible();
  await expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
  await page.reload();
  await expect(finale.getByText("بدأ", { exact: true })).toBeVisible();
  await expect(change).toHaveCount(0);
  await finale.getByRole("button", { name: "معلومات إضافية", exact: true }).click();
  await expect(page.getByText("بدأ الختام ولا يمكن تغيير وقته أو هدفه")).toBeVisible();

  // The goal is missed: the screen says so; the event ends and the screen stays open for the finale.
  await control(page, "/finale-step", { eventId, step: "finish-goal" });
  await expect(screen.getByText("لم يتحقق الهدف هذه المرة")).toBeVisible(STATUS);
  await control(page, "/event-status", { eventId, status: "ended", endedDaysAgo: 0 });
  await expect(screen.getByText("يُعلن الفائزون بعد قليل")).toBeVisible(STATUS);
  await expect(screen.getByText(`sara_${suffix}`)).toHaveCount(0);

  // The owner confirms and reveals on the Prizes and results page; only then do the winners reach the screen.
  await page.goto(`${eventUrl}/prizes`);
  await page.getByRole("button", { name: "تأكيد النتائج" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "تأكيد النتائج" }).click();
  await expect(page.locator("[aria-current=step]")).toContainText("إعلان الفائزين");
  await expect(screen.getByText(`sara_${suffix}`)).toHaveCount(0);
  await page.getByRole("button", { name: "إعلان الفائزين" }).click();
  const reveal = page.getByRole("dialog", { name: "إعلان الفائزين" });
  await expect(reveal).toContainText("من المركز الأخير إلى الأول");
  await reveal.getByRole("button", { name: "إعلان الفائزين" }).click();
  await expect(page.getByRole("dialog", { name: "أُعلن الفائزون!" })).toBeVisible();

  await expect(screen.getByText(`sara_${suffix}`)).toBeVisible(STATUS);
  const rows = screen.getByRole("listitem");
  await expect(rows.nth(0)).toContainText(`sara_${suffix}`, STATUS);
  await expect(rows.nth(1)).toContainText(`khalid_${suffix}`);
  // exact: the random username suffix can contain "150".
  await expect(screen.getByText("150", { exact: true })).toHaveCount(0);
  await expect(screen.getByText("الفائزون")).toBeVisible();
  await expectNoSidewaysScroll(screen);

  // The dashboard says the winners are on the screen, and the finale can still be cleared.
  await page.goto(`${eventUrl}/big-screen`);
  await aboutResults.click();
  await expect(page.getByText("أُعلن الفائزون، وأسماؤهم على الشاشة الآن.")).toBeVisible();
  await finale.getByRole("button", { name: /^إجراءات أخرى: / }).click();
  await page.getByRole("menuitem", { name: "إلغاء الختام" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "إلغاء الختام" }).click();
  await expect(page.getByText("أُلغي الختام.")).toBeVisible();
  await expect(page.getByText("لم يُحدَّد وقت الختام بعد")).toBeVisible();
  await tv.close();
});

test("an English finale reads left to right and a refused time is explained", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(150_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");
  const eventId = eventUrl.split("/").at(-1) ?? "";
  await control(page, "/event-status", { eventId, status: "live" });
  await control(page, "/big-screen-seed", { eventId });

  await page.goto(`${eventUrl.replace("/ar/", "/en/")}/big-screen`);
  await expect(page.getByRole("heading", { name: "Live finale" })).toBeVisible();
  await page.getByRole("button", { name: "Set the finale" }).click();
  const form = page.getByRole("dialog", { name: "Live finale" });
  const time = form.getByLabel("Finale time");
  await time.fill(riyadhIn(-30));
  await form.getByRole("button", { name: "Save the finale" }).click();
  await expect(
    form.getByText(
      "Pick a time in the future, after the event starts and within 23 hours after it ends.",
    ),
  ).toBeVisible();
  await expect(time).toBeFocused();

  await time.fill(riyadhIn(30));
  await form.getByRole("button", { name: "Save the finale" }).click();
  await expect(page.getByText("Finale saved. Screens update within a few seconds.")).toBeVisible();
  await expect(form).toHaveCount(0);
  await showNoScene(page, "en");

  const tv = await browser.newContext();
  const screen = await tv.newPage();
  await screen.goto("/en/screen");
  await pairDevice(page, eventUrl, { code: await codeOn(screen), name: "Stage screen" });
  await expect(screen.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(screen.getByText("The finale", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(screen.getByText("The finale starts in")).toBeVisible();
  await tv.close();
});
