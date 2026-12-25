import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { eventOf, makeQuest } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";
import { openForm, questRow } from "#e2e/quest-form.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;
const STAGE = "ابحث عن المسرح";
const SPONSORS = "زر جناح الرعاة";

type Impact = {
  eligible: boolean;
  completions: number;
  players: number;
  raise: number;
  lower: number;
};

/** The builder page of a live event with two quests that real players completed (3 players on one, 2 on the other). */
async function playedEvent(
  page: Page,
  project: string,
): Promise<{ base: string; stage: string; questsPath: string }> {
  await openBuilder(page, project);
  const event = eventOf(page);
  const { organizerId, eventId } = event;
  await makeQuest(page, event, { ar: STAGE });
  await makeQuest(page, event, { ar: SPONSORS });
  const moved = await page.request.post(`${CONTROL}/event-status`, {
    data: { eventId, status: "live" },
  });
  expect(moved.status()).toBe(204);
  const tag = `${project.slice(0, 2)}${Date.now() % 1_000_000}`;
  for (const [title, count] of [
    [STAGE, 3],
    [SPONSORS, 2],
  ] as const) {
    const seeded = await page.request.post(`${CONTROL}/played`, {
      data: {
        eventId,
        ar: title,
        usernames: Array.from({ length: count }, (_, n) => `pl${count}_${tag}_${n}`),
      },
    });
    expect(seeded.status(), await seeded.text()).toBe(204);
  }
  await page.reload();
  await expect(questRow(page, SPONSORS)).toBeVisible();
  const questsPath = `/v1/organizers/${organizerId}/events/${eventId}/quests`;
  const listed = await page.request.get(questsPath);
  const { categories } = (await listed.json()) as {
    categories: { quests: { id: string; title: { ar: string } }[] }[];
  };
  const stage = categories.flatMap((c) => c.quests).find((q) => q.title.ar === STAGE)?.id ?? "";
  return { base: page.url(), stage, questsPath };
}

async function impactAt(
  page: Page,
  played: Readonly<{ stage: string; questsPath: string }>,
  points: number,
): Promise<Impact> {
  const answer = await page.request.get(
    `${played.questsPath}/${played.stage}/impact?points=${points}`,
  );
  expect(answer.status()).toBe(200);
  return (await answer.json()) as Impact;
}

/**
 * Changing the points of a quest that real players completed, and deleting one, in a live event (T-604, FR-411 to
 * FR-413), in Arabic: the dialogs show the real counts, choose nothing for the person, change nothing when cancelled, and
 * send the chosen answer.
 */
test("new points on a played quest ask future or past first, and Cancel changes nothing", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const played = await playedEvent(page, info.project.name);
  const form = await openForm(page, STAGE);
  const points = form.getByRole("textbox", { name: "نقاط", exact: true });
  const publish = form.getByRole("button", { name: "حفظ ونشر" });
  const before = Number(await points.inputValue());
  await points.fill(String(before + 15));
  await publish.click();

  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("heading", { name: `تغيير نقاط «${STAGE}»؟` })).toBeFocused();
  await expect(dialog).toContainText("مرات الإنجاز حتى الآن: 3، وعدد المنجزين: 3.");
  // Nothing is chosen for the person: the button waits for a choice.
  const save = dialog.getByRole("button", { name: "حفظ النقاط" });
  await expect(save).toBeDisabled();
  await expect(dialog.getByLabel(/^الإنجازات القادمة فقط/)).not.toBeChecked();
  const past = dialog.getByLabel(/^الإنجازات السابقة أيضًا/);
  await expect(past).not.toBeChecked();
  await past.check();
  await expect(past).toHaveAccessibleName(/\(3 بالزيادة، 0 بالنقص\)/);
  await expect(save).toBeEnabled();

  // Cancel sends nothing: the real completions still stand at the old points, and the form keeps what was typed.
  await dialog.getByRole("button", { name: "إلغاء" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(publish).toBeFocused();
  await expect(points).toHaveValue(String(before + 15));
  expect(await impactAt(page, played, before)).toMatchObject({ raise: 0, lower: 0 });

  // "Future only" saves the new points and leaves the three past completions where they were.
  await publish.click();
  await dialog.getByLabel(/^الإنجازات القادمة فقط/).check();
  await dialog.getByRole("button", { name: "حفظ النقاط" }).click();
  await expect(form).toHaveCount(0);
  await expect(questRow(page, STAGE)).toContainText(String(before + 15));
  expect(await impactAt(page, played, before)).toMatchObject({ raise: 0, lower: 0 });
  expect(await impactAt(page, played, before + 15)).toMatchObject({ raise: 3, lower: 0 });

  // "Past too" writes the new points for the three of them.
  await openForm(page, STAGE);
  await points.fill(String(before + 30));
  await publish.click();
  await dialog.getByLabel(/^الإنجازات السابقة أيضًا/).check();
  await dialog.getByRole("button", { name: "حفظ النقاط" }).click();
  await expect(form).toHaveCount(0);
  await expect(questRow(page, STAGE)).toContainText(String(before + 30));
  expect(await impactAt(page, played, before + 30)).toMatchObject({ raise: 0, lower: 0 });
  expect(await impactAt(page, played, before)).toMatchObject({ raise: 0, lower: 3 });
});

test("what is refused after the question about the points is said on the form", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  await playedEvent(page, info.project.name);
  const form = await openForm(page, STAGE);
  await form.getByRole("textbox", { name: "نقاط", exact: true }).fill("25");
  // Somebody was the first to finish it while the form stood open.
  await page.route("**/quests/*", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({
          status: 409,
          json: { code: "first_bonus_paid", message: { ar: "مُنحت", en: "Given" }, details: {} },
        })
      : route.fallback(),
  );
  await form.getByRole("button", { name: "حفظ ونشر" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByLabel(/^الإنجازات القادمة فقط/).check();
  await dialog.getByRole("button", { name: "حفظ النقاط" }).click();
  await expect(dialog).toHaveCount(0);
  const why = form.getByRole("alert").filter({ hasText: "مُنحت هذه المكافأة من قبل" });
  await expect(why).toBeVisible();

  // The next question opens over it: nothing lies on its buttons.
  await form.getByRole("button", { name: "حفظ ونشر" }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
});

test("deleting a played quest asks keep or remove first, and Cancel keeps the quest", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  await playedEvent(page, info.project.name);
  const remove = async () =>
    (await openMore(page, SPONSORS)).getByRole("menuitem", { name: "حذف مهمة" }).click();

  await remove();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("heading", { name: "حذف مهمة؟" })).toBeFocused();
  await expect(dialog).toContainText(
    `مرات إنجاز «${SPONSORS}»: 2، وعدد المنجزين: 2. ماذا يحدث لنقاطهم؟`,
  );
  const confirm = dialog.getByRole("button", { name: "حذف مهمة" });
  // Nothing is chosen for the person: the button waits for a choice.
  await expect(confirm).toBeDisabled();
  await expect(dialog.getByLabel(/^تبقى نقاطهم/)).not.toBeChecked();
  await expect(dialog.getByLabel(/^تُسحب نقاط هذا الإنجاز/)).not.toBeChecked();
  await dialog.getByLabel(/^تُسحب نقاط هذا الإنجاز/).check();
  await expect(confirm).toBeEnabled();

  await dialog.getByRole("button", { name: "إلغاء" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: `إجراءات أخرى: ${SPONSORS}` })).toBeFocused();
  await expect(questRow(page, SPONSORS)).toHaveCount(1);

  await remove();
  await dialog.getByLabel(/^تبقى نقاطهم/).check();
  await dialog.getByRole("button", { name: "حذف مهمة" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(questRow(page, SPONSORS)).toHaveCount(0);
  await expect(questRow(page, STAGE)).toHaveCount(1);
});
