import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { eventOf } from "#e2e/new-event.ts";
import { API_ORIGIN, CONTROL_PORT } from "#e2e/paths.ts";
import { MORE_OPTIONS, addQuest, newQuest, openFold, openForm, questRow } from "#e2e/quest-form.ts";

/**
 * The first-N bonus (T-313), in Arabic: a quest saved with a bonus for its first 2 players shows "First 2: 2 left";
 * two players complete it through the API and each gets the bonus, the third finds it all taken; the list then says
 * none is left and the form keeps the bonus's points as they are. Desktop and phone.
 */

const API = API_ORIGIN;
const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("pays the bonus to the first two players, and the third finds it all taken", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const form = await newQuest(page, "enter_code", "بوابة الدخول");
  await form.getByRole("textbox", { name: "الرمز", exact: true }).fill("NAJD2030");
  await openFold(form, MORE_OPTIONS);
  await form.getByRole("checkbox", { name: "مكافأة الأوائل" }).check();
  await form.getByRole("textbox", { name: /^المكافأة \(/ }).fill("25");
  await form.getByRole("textbox", { name: /^لأول كم/ }).fill("2");
  await expectNoSidewaysScroll(page);
  await addQuest(form);
  const quest = questRow(page, "بوابة الدخول");
  await expect(quest.getByText("أول 2: بقي 2")).toBeVisible();

  const { eventId } = eventOf(page);
  await page.request.post(`${CONTROL}/event-status`, { data: { eventId, status: "live" } });
  const tokenOf = async (n: number) =>
    (
      (await (
        await page.request.post(`${CONTROL}/player-token`, {
          data: { eventId, usernames: [`bonus_${info.project.name}_${n}_${Date.now() % 1e6}`] },
        })
      ).json()) as { token: string }
    ).token;
  const players = [await tokenOf(1), await tokenOf(2), await tokenOf(3)];
  const questsOf = async (token: string) =>
    (await (
      await page.request.get(`${API}/v1/events/${eventId}/quests`, {
        headers: { authorization: `Bearer ${token}` },
      })
    ).json()) as {
      categories: { quests: { id: string; firstBonus: { left: number; mine: unknown } }[] }[];
    };
  const questId = (await questsOf(players[0] ?? "")).categories[0]?.quests[0]?.id ?? "";
  const answers: { firstBonus: { place: number | null } }[] = [];
  for (const token of players) {
    const paid = await page.request.post(`${API}/v1/quests/${questId}/complete`, {
      headers: { authorization: `Bearer ${token}`, "idempotency-key": crypto.randomUUID() },
      data: { proof: { type: "code", code: "NAJD2030" } },
    });
    expect(paid.status(), await paid.text()).toBe(200);
    answers.push(await paid.json());
  }
  expect(answers.map((answer) => answer.firstBonus.place)).toEqual([1, 2, null]);
  // The counts are kept per event for 2 seconds (ADR-263): read again once the first read's copy is stale.
  await page.waitForTimeout(2100);
  const third = (await questsOf(players[2] ?? "")).categories[0]?.quests[0]?.firstBonus;
  expect(third).toMatchObject({ left: 0, mine: null });

  await page.reload();
  await expect(quest.getByText("أول 2: بقي 0")).toBeVisible();
  // All of it is given, so it gives nothing now and reads as off; switched on again it can be for more players.
  // Somebody has it already: its worth stays, and the info button beside it says why. For how many can still change.
  const paid = await openForm(page, "بوابة الدخول");
  const bonus = paid.getByRole("checkbox", { name: "مكافأة الأوائل" });
  await expect(bonus).not.toBeChecked();
  await bonus.check();
  await expect(paid.getByRole("textbox", { name: /^المكافأة \(/ })).toBeDisabled();
  await expect(paid.getByText("حصل عليها 2 حتى الآن، فلا تتغيّر قيمتها")).toBeAttached();
  await expect(paid.getByRole("textbox", { name: /^لأول كم/ })).toBeEnabled();
  await expectNoSidewaysScroll(page);
});
