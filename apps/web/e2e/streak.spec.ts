import { expect, test, type Page } from "@playwright/test";
import { freshAddress, signUp } from "#e2e/mail.ts";
import { makeEvent } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * The event's day streak (T-405b, FR-418), in English and in Arabic, on desktop and phone: the owner of a three-day event
 * turns it on in its row on Features, opens its settings from there, sets a bonus, closes a weekday and a date, saves, and
 * finds it all again after a reload; a bad bonus and a date outside the event are refused in words, under their fields.
 * The single-day wording and what an editor sees are in organizers.spec.ts.
 */

const PASSWORD = "an organizer's own pass phrase";

const WORDS = {
  en: {
    title: "Day streak",
    enable: "Run a day streak in the event",
    bonus: /^Daily bonus/,
    friday: "Friday",
    date: "Date of a closed day",
    add: "Add",
    save: "Save",
    saved: "Saved",
    settings: "Daily bonus",
    pays: "Daily bonus: +25",
    day: "2 Nov 2030",
    badBonus: "The bonus is a whole number from 1 to 100,000, or leave it empty.",
    badDate: "A closed date must be one of the event's days.",
    dir: "ltr",
  },
  ar: {
    title: "سلسلة الأيام",
    enable: "تشغيل سلسلة الأيام في الفعالية",
    bonus: /^المكافأة اليومية/,
    friday: "الجمعة",
    date: "تاريخ يوم مغلق",
    add: "إضافة",
    save: "حفظ",
    saved: "حُفظت",
    settings: "المكافأة اليومية",
    pays: "المكافأة اليومية: \u200e+25",
    day: "2 نوفمبر 2030",
    badBonus: "المكافأة عدد صحيح من 1 إلى 100,000، أو اتركها فارغة.",
    badDate: "تاريخ الإغلاق يجب أن يكون أحد أيام الفعالية.",
    dir: "rtl",
  },
} as const;

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Signs up a new organizer with a three-day draft event, and opens the event's Features in this language. */
async function openThreeDayEvent(page: Page, project: string, language: "en" | "ar") {
  const words = WORDS[language];
  const email = `streak.${project}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@riyadh.test`;
  await freshAddress(page);
  await signUp(page, "Najd Streak Co", email, PASSWORD);
  const times = { startsAt: "2030-11-01T09:00", endsAt: "2030-11-03T17:00" };
  const { organizerId, eventId } = await makeEvent(page, { en: "Streak Rally" }, times);
  await page.goto(`/${language}/organizers/${organizerId}/events/${eventId}/features`);
  await expect(page.getByRole("link", { name: words.settings, exact: true })).toBeVisible();
}

for (const language of ["en", "ar"] as const) {
  test(`saves the event's streak settings and reads them back (${language})`, async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    page.on("pageerror", (error) => {
      throw error;
    });
    const words = WORDS[language];
    await openThreeDayEvent(page, info.project.name, language);
    await expect(page.locator("html")).toHaveAttribute("dir", words.dir);
    const enable = page.getByRole("checkbox", { name: words.enable });
    await enable.check();
    await expect(enable).toHaveAttribute("aria-busy", "false");
    await page.getByRole("link", { name: words.settings, exact: true }).click();
    await expect(page).toHaveURL(/\/features\?edit=streak$/);
    const drawer = page.getByRole("dialog", { name: words.title });

    await drawer.getByLabel(words.bonus).fill("25");
    await drawer.getByRole("checkbox", { name: words.friday }).check();
    await drawer.getByLabel(words.date).fill("2030-11-02");
    await drawer.getByRole("button", { name: words.add, exact: true }).click();
    await expect(drawer.getByText(words.day, { exact: true })).toBeVisible();
    await expectNoSidewaysScroll(page);
    // The switch has just said "Saved" too, so the page's words alone would not show that this save arrived.
    const saved = page.waitForResponse(
      (answer) => answer.request().method() === "PUT" && answer.url().endsWith("/streak"),
    );
    await drawer.getByRole("button", { name: words.save, exact: true }).click();
    expect((await saved).ok()).toBe(true);
    await expect(page.getByText(words.saved, { exact: true })).toBeVisible();

    await page.reload();
    await expect(enable).toBeChecked();
    await expect(page.getByRole("link", { name: words.pays, exact: true })).toBeVisible();
    await expect(drawer.getByLabel(words.bonus)).toHaveValue("25");
    await expect(drawer.getByRole("checkbox", { name: words.friday })).toBeChecked();
    await expect(drawer.getByText(words.day, { exact: true })).toBeVisible();

    await drawer.getByLabel(words.bonus).fill("0");
    await drawer.getByRole("button", { name: words.save, exact: true }).click();
    await expect(drawer.getByText(words.badBonus)).toBeVisible();
    await expect(drawer.getByLabel(words.bonus)).toBeFocused();

    // A date that was chosen and not added is saved along; one outside the event is refused under it.
    await drawer.getByLabel(words.bonus).fill("25");
    await drawer.getByLabel(words.date).fill("2030-12-25");
    await drawer.getByRole("button", { name: words.save, exact: true }).click();
    await expect(drawer.getByText(words.badDate)).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
}

/** Turning the streak off in a live event says what players lose first; Cancel changes nothing (FR-1031). */
test("asks before a live event's streak is turned off", async ({ page }, info) => {
  test.setTimeout(120_000);
  page.on("pageerror", (error) => {
    throw error;
  });
  const words = WORDS.ar;
  await openThreeDayEvent(page, info.project.name, "ar");
  const eventId = /\/events\/([0-9a-f-]{36})/.exec(page.url())?.[1];
  const enable = page.getByRole("checkbox", { name: words.enable });
  await enable.check();
  await expect(enable).toHaveAttribute("aria-busy", "false");

  const live = await page.request.post(`http://127.0.0.1:${CONTROL_PORT}/event-status`, {
    data: { eventId, status: "live" },
  });
  expect(live.status()).toBe(204);
  await page.reload();
  // The switch stays where it is until the question is answered, so it is pressed and not told to be off.
  await enable.click();
  const asking = page.getByRole("alertdialog", { name: `إيقاف «${words.title}»؟` });
  await expect(asking).toContainText("تختفي هذه الميزة من التطبيق الآن.");
  await asking.getByRole("button", { name: "إلغاء" }).click();
  await expect(asking).toHaveCount(0);
  await page.reload();
  await expect(enable).toBeChecked();

  await enable.click();
  await asking.getByRole("button", { name: "إيقاف" }).click();
  await expect(page.getByText(words.saved, { exact: true })).toBeVisible();
  await page.reload();
  await expect(enable).not.toBeChecked();
});
