import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { eventOf, makeQuest } from "#e2e/new-event.ts";
import { API_ORIGIN, CONTROL_PORT } from "#e2e/paths.ts";
import { openFold, questRow } from "#e2e/quest-form.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/** A survey with one question and two answers to choose from. */
const survey = (question: string, answers: readonly [string, string]) => ({
  type: "survey",
  config: {
    questions: [
      {
        id: "q1",
        kind: "choice",
        text: { ar: question },
        choices: answers.map((ar, at) => ({ id: `c${at + 1}`, text: { ar } })),
      },
    ],
  },
});

/** A player of the live event answers the event's first quest, a survey, with its first choice. */
async function answerSurvey(page: Page, eventId: string, username: string): Promise<void> {
  const live = { eventId, status: "live" };
  expect((await page.request.post(`${CONTROL}/event-status`, { data: live })).status()).toBe(204);
  const enrolled = await page.request.post(`${CONTROL}/player-token`, {
    data: { eventId, usernames: [username] },
  });
  const { token } = (await enrolled.json()) as { token: string };
  const headers = { authorization: `Bearer ${token}`, "idempotency-key": crypto.randomUUID() };
  const listed = await page.request.get(`${API_ORIGIN}/v1/events/${eventId}/quests`, { headers });
  const { categories } = (await listed.json()) as {
    categories: { quests: { id: string }[] }[];
  };
  const questId = categories[0]?.quests[0]?.id ?? "";
  const answered = await page.request.post(`${API_ORIGIN}/v1/quests/${questId}/survey`, {
    headers,
    data: { answers: { q1: "c1" } },
  });
  expect(answered.status(), await answered.text()).toBe(201);
}

/**
 * A survey's results for the team and its speaker (T-508): the spreadsheet export, the speaker's link opened with no
 * account and stopped, the owner's quest ratings switch, and the results on the agenda row of a session that links the
 * survey.
 */
test("exports a survey's results, shares them with a speaker and stops sharing", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(150_000);
  await openBuilder(page, info.project.name);
  const event = eventOf(page);
  const TITLE = "رأيك في الفعالية";
  await makeQuest(
    page,
    event,
    { ar: TITLE },
    survey("أي جلسة أعجبتك؟", ["الذكاء الاصطناعي", "الويب"]),
  );
  await page.reload();
  // The trail names the quest; what is asked in it stays inside.
  await expect(questRow(page, TITLE)).not.toContainText("أعجب");
  const results = page.getByRole("dialog", { name: TITLE });
  const openResults = async () => {
    const menu = await openMore(page, TITLE);
    await menu.getByRole("menuitem", { name: "نتائج الاستبيان" }).click();
    await expect(results).toBeVisible();
  };
  const take = results.getByRole("button", { name: "تصدير النتائج" });

  await openResults();
  await expect(results.getByText("لا إجابات بعد")).toBeVisible();
  await expect(take).toHaveCount(0);

  await answerSurvey(page, event.eventId, `survey_${info.project.name}_${Date.now() % 1e6}`);
  await page.goto(page.url().replace(/\?.*$/, ""));
  await openResults();
  await expect(results.getByText(/عدد الإجابات: 1\./)).toBeVisible();
  const download = page.waitForEvent("download");
  await take.click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("survey-results.csv");
  const csv = readFileSync(await file.path(), "utf8");
  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain("أي جلسة أعجبتك؟");
  expect(csv).toMatch(/الذكاء الاصطناعي"?,"?1/);

  await expect(results.getByRole("heading", { name: "مشاركة مع المتحدث" })).toBeVisible();
  const active = results.getByText("الرابط فعّال.");
  const make = results.getByRole("button", { name: "إنشاء رابط", exact: true });
  await make.click();
  const making = page.getByRole("alertdialog");
  await expect(making).toContainText("يستطيع أي شخص لديه الرابط رؤية النتائج دون تسجيل الدخول.");
  await making.getByRole("button", { name: "إلغاء" }).click();
  await expect(making).toHaveCount(0);
  await expect(active).toHaveCount(0);
  await make.click();
  await making.getByRole("button", { name: "إنشاء رابط" }).click();
  await expect(active).toBeVisible();
  const link = await results.getByRole("textbox", { name: "رابط النتائج" }).inputValue();
  expect(link).toMatch(/\/ar\/r#[A-Za-z0-9_-]{43}$/);

  const speaker = await (await browser.newContext()).newPage();
  await speaker.goto(link);
  await expect(speaker.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(speaker.getByRole("heading", { level: 1 })).toContainText("رأيك في الفعالية");
  await expect(speaker.getByText(/عدد الإجابات: 1\./)).toBeVisible();
  await expect(speaker.getByText(/لا تظهر الأسماء/)).toBeVisible();
  await speaker.evaluate(() => window.location.assign("#incomplete"));
  await expect(speaker.getByText("الرابط ناقص. اطلب من المنظِّم رابطًا جديدًا.")).toBeVisible();
  await expect(speaker.getByTestId("shared-survey-quest")).toHaveCount(0);
  await speaker.evaluate((url) => window.location.assign(url), link);
  await expect(speaker.getByTestId("shared-survey-quest")).toHaveText("رأيك في الفعالية");
  await expect(speaker).toHaveURL(link);

  await results.getByRole("button", { name: "إيقاف المشاركة" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "إيقاف المشاركة" }).click();
  await expect(page.getByText(/أُوقفت المشاركة/)).toBeVisible();
  await expect(active).toHaveCount(0);
  await speaker.reload();
  await expect(speaker.getByText("لم يعد هذا الرابط فعّالًا.")).toBeVisible();
  await speaker.goto(link.replace(/#.*$/, ""));
  await expect(speaker.getByText("الرابط ناقص. اطلب من المنظِّم رابطًا جديدًا.")).toBeVisible();
  await speaker.context().close();
});

test("the owner lets players rate what they have completed", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await page.goto(page.url().replace(/\/quests$/, "/features"));
  const ratings = page.getByLabel(/السماح بتقييم/);
  await expect(ratings).not.toBeChecked();
  await ratings.check();
  await expect(ratings).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(ratings).toBeChecked();
});

test("opens a session's survey results from its row on the agenda", async ({ page }, info) => {
  test.setTimeout(150_000);
  await openBuilder(page, info.project.name);
  const base = page.url().replace("/quests", "").replace("/ar/", "/en/");
  const asked = survey("هل أفادتك الجلسة؟", ["نعم", "لا"]);
  await makeQuest(page, eventOf(page), { ar: "رأيك في الجلسة" }, asked);

  await page.goto(base + "/sessions");
  await page.getByRole("button", { name: "Add a session" }).first().click();
  const added = page.getByRole("dialog", { name: "Add a session" });
  await added.getByLabel("Title in English").fill("Closing talk");
  await added.getByLabel(/^Starts/).fill("2030-11-01T10:00");
  await added.getByLabel(/^Ends/).fill("2030-11-01T11:00");
  await openFold(added, "More options");
  await added.getByLabel(/^Linked/).selectOption({ label: "رأيك في الجلسة" });
  await added.getByRole("button", { name: "Add a session" }).click();
  await expect(added).toHaveCount(0);

  await page.getByRole("link", { name: "Closing talk" }).click();
  const session = page.getByRole("dialog", { name: "Closing talk" });
  await session.getByRole("button", { name: "More actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Survey results" }).click();
  const results = page.getByRole("dialog", { name: "رأيك في الجلسة" });
  await expect(results.getByText("No answers yet")).toBeVisible();
  await expect(results.getByRole("heading", { name: "Share with the speaker" })).toBeVisible();
  await results.getByRole("button", { name: "Close", exact: true }).click();
  await expect(results).toHaveCount(0);
});
