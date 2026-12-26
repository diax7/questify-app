import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openPageMenu } from "#e2e/nav.ts";
import { send } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * The shop window on the dashboard (T-410b, ADR-336, ADR-338), in both languages: the closing line, the days field's
 * rules after the end and once closed, `daysAfter` sent only when it changed, and the words of each refusal when the
 * page was stale. The event is a draft that ends on 2030-11-01 17:00 with the default 3 days after, so it closes on
 * 2030-11-04 17:00 until the days change.
 */
const TEXT = {
  ar: {
    settings: "إعدادات المتجر",
    days: "أيام بقاء المتجر بعد الفعالية",
    pickup: "مهلة الاستلام",
    save: "حفظ",
    saved: "حُفظت",
    closes: (day: number) => new RegExp(`إغلاق المتجر: .*${day} نوفمبر`),
    closesAny: /إغلاق المتجر: /,
    closedAny: /أُغلق المتجر: /,
    shorterInvalid: "بعد نهاية الفعالية لا يمكن تقصير مدة بقاء المتجر.",
    lockedShorter:
      "لا يمكن تقصير مدة بقاء المتجر بعد نهاية الفعالية، فقد أُعلن موعد الإغلاق. يمكنك زيادتها فقط.",
    lockedClosed: "أُغلق المتجر ولا يمكن تغيير أيامه، حتى بالزيادة.",
    deskClosesFirst: "يُغلق قبل المتجر",
  },
  en: {
    settings: "Shop settings",
    days: "Days open after the event",
    pickup: "Pickup time",
    save: "Save",
    saved: "Saved",
    closes: (day: number) => new RegExp(`Shop closes .*${day} Nov`),
    closesAny: /Shop closes /,
    closedAny: /Shop closed /,
    shorterInvalid: "After the event ends, the shop's days can't be shortened.",
    lockedShorter:
      "After the event ends, the shop's days can't be shortened, because the closing date has already been shown. You can only add days.",
    lockedClosed: "The shop has closed, so its days can't change, not even to add more.",
    deskClosesFirst: "Closes before the shop",
  },
} as const;

type Language = keyof typeof TEXT;

const control = `http://127.0.0.1:${CONTROL_PORT}`;

/** Signs up, creates the draft event and opens its Rewards page in the language. */
async function openRewards(page: Page, project: string, language: Language) {
  await openBuilder(page, project);
  const ids = /\/organizers\/([0-9a-f-]{36})\/events\/([0-9a-f-]{36})\/quests/.exec(page.url());
  const [, organizerId, eventId] = ids ?? [];
  const url = page
    .url()
    .replace(/\/quests$/, "/rewards")
    .replace("/ar/", `/${language}/`);
  await page.goto(url);
  return {
    url,
    eventId: eventId ?? "",
    shop: `/v1/organizers/${organizerId}/events/${eventId}/shop`,
  };
}

/** The drawer with the shop's settings, and what the tests do in it. */
function settingsOf(page: Page, language: Language) {
  const t = TEXT[language];
  const drawer = page.getByRole("dialog", { name: t.settings });
  const sent = () => page.waitForRequest((r) => r.method() === "PUT" && r.url().endsWith("/shop"));
  return {
    drawer,
    days: drawer.getByRole("textbox", { name: t.days }),
    pickup: drawer.getByRole("combobox", { name: t.pickup }),
    open: async () => {
      const menu = await openPageMenu(page);
      await menu.getByRole("menuitem", { name: t.settings }).click();
      await expect(drawer).toBeVisible();
    },
    /** Presses Save; the answer is the request's body. */
    save: async (): Promise<unknown> => {
      const request = sent();
      await drawer.getByRole("button", { name: t.save, exact: true }).click();
      return (await request).postDataJSON() as unknown;
    },
    saved: async () => {
      await expect(page.getByRole("status").filter({ hasText: t.saved })).toBeVisible();
      await expect(drawer).toBeHidden();
    },
  };
}

/** Saves shop settings from outside the form with the page's own session, as another editor would. */
async function putShop(page: Page, shop: string, body: Record<string, unknown>) {
  const status = await page.evaluate(
    async ([path, payload]) => {
      const response = await fetch(path as string, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      return response.status;
    },
    [shop, body] as const,
  );
  expect(status).toBe(200);
}

/** One reward on the shelf: the desk's row stands over it. */
const makeReward = (page: Page, shop: string) =>
  send(page, "POST", shop.replace(/shop$/, "rewards"), {
    kind: "item",
    name: { ar: "هودي الفعالية", en: "Event hoodie" },
    description: { ar: "", en: "" },
    price: 250,
    stock: 3,
    perPlayerLimit: null,
    opensAt: null,
    closesAt: null,
    section: null,
    tags: { new: false, limited: false },
  });

async function endEvent(request: APIRequestContext, eventId: string, endedDaysAgo: number) {
  const answer = await request.post(`${control}/event-status`, {
    data: { eventId, status: "ended", endedDaysAgo },
  });
  expect(answer.status()).toBe(204);
}

async function expectNoSideways(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
}

for (const language of ["ar", "en"] as const) {
  const t = TEXT[language];

  test(`the shop's days only grow after the event ends (${language})`, async ({
    page,
    request,
  }, info) => {
    test.setTimeout(120_000);
    const { url, eventId, shop } = await openRewards(page, info.project.name, language);
    const main = page.getByRole("main");
    const settings = settingsOf(page, language);

    // Before the end: the closing line says when, in the form already as it is typed, and the days change freely.
    await expect(main.getByText(t.closes(4))).toBeVisible();
    await settings.open();
    await settings.days.fill("5");
    await expect(settings.drawer.getByText(t.closes(6))).toBeVisible();
    await settings.save();
    await settings.saved();
    await expect(main.getByText(t.closes(6))).toBeVisible();

    // A desk whose last window ends before the shop closes says so.
    const desk = main.getByText(t.deskClosesFirst);
    await expect(desk).toHaveCount(0);
    await putShop(page, shop, {
      desk: {
        location: { ar: "القاعة ب", en: "Hall B" },
        hours: [{ opensAt: "2030-11-01T09:00", closesAt: "2030-11-01T16:00" }],
      },
    });
    await makeReward(page, shop);
    await page.reload();
    await expect(desk).toBeVisible();

    // After the end, while open: only longer. Less is refused under the field and never sent.
    await endEvent(request, eventId, 1);
    await page.goto(url);
    await expect(main.getByText(t.closesAny)).toBeVisible();
    await settings.open();
    await expect(settings.days).toBeEnabled();
    await settings.days.fill("2");
    await settings.drawer.getByRole("button", { name: t.save, exact: true }).click();
    await expect(settings.drawer.getByRole("alert")).toHaveText(t.shorterInvalid);
    await expect(settings.days).toBeFocused();

    // Saving something else does not send the days (a stale page cannot trip over them).
    await settings.days.fill("5");
    await settings.pickup.selectOption("60");
    expect(await settings.save()).not.toHaveProperty("daysAfter");
    await settings.saved();

    // Longer is saved.
    await settings.open();
    await settings.days.fill("7");
    expect(await settings.save()).toMatchObject({ daysAfter: 7 });
    await settings.saved();

    // A stale page: someone else lengthened it to 9 while this form was open and asks for 8. What the page would read by
    // itself meanwhile waits until the form is sent, or it knows the 9 already and refuses the 8 before it is sent.
    await settings.open();
    await expect(settings.days).toHaveValue("7");
    const held: { goOn?: () => void } = {};
    const sent = new Promise<void>((resolve) => {
      held.goOn = resolve;
    });
    await page.route(`**${shop.replace(/shop$/, "rewards")}`, async (route) => {
      await sent;
      await route.continue();
    });
    await putShop(page, shop, { daysAfter: 9 });
    await settings.days.fill("8");
    await settings.save();
    held.goOn?.();
    await expect(page.getByRole("alert").filter({ hasText: t.lockedShorter })).toBeVisible();
    await expect(settings.drawer.getByText(t.shorterInvalid)).toBeVisible();
    await expectNoSideways(page);
  });

  test(`a closed shop's days are frozen (${language})`, async ({ page, request }, info) => {
    test.setTimeout(120_000);
    const { url, eventId } = await openRewards(page, info.project.name, language);
    const main = page.getByRole("main");
    const settings = settingsOf(page, language);

    // Ended 2 days ago with 3 days after: still open, so the form opens with a field that can change.
    await endEvent(request, eventId, 2);
    await page.goto(url);
    await expect(main.getByText(t.closesAny)).toBeVisible();
    await settings.open();
    await expect(settings.days).toBeEnabled();

    // The shop closes while the form is open; asking for more days is refused in words.
    await endEvent(request, eventId, 10);
    await settings.days.fill("8");
    await settings.save();
    await expect(page.getByRole("alert").filter({ hasText: t.lockedClosed })).toBeVisible();
    await expect(settings.drawer.getByText(t.closedAny)).toBeVisible();
    await expect(settings.days).toBeDisabled();
    await expect(settings.days).toHaveValue("3");

    // The rest of the settings still save, without the days.
    await page.reload();
    // The form is still open, by its address; the line stands on the page and in the form.
    await expect(settings.drawer.getByText(t.closedAny)).toBeVisible();
    await expect(main.getByText(t.closedAny).first()).toBeVisible();
    await expect(settings.days).toBeDisabled();
    await settings.pickup.selectOption("60");
    expect(await settings.save()).not.toHaveProperty("daysAfter");
    await settings.saved();
    await expectNoSideways(page);
  });
}
