import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { makeEvent } from "#e2e/new-event.ts";

/**
 * Event templates (T-601b, FR-1015): a new event starts from one of the four templates, from another event or from nothing,
 * each a card that is pressed once; an event made from a template holds its categories and quests in both languages; and the
 * guided setup's first step fills an empty draft from one after a confirmation. Arabic (right to left) and English, on a
 * phone, without a sideways scroll.
 */

const PHONE = { width: 390, height: 844 };

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** The events list of the organizer the builder opened, in the language of the address. */
async function eventsList(page: Page, project: string, language: "ar" | "en"): Promise<string> {
  await openBuilder(page, project);
  const list = page.url().replace(/\/[0-9a-f-]{36}\/quests$/, "");
  return list.replace("/ar/", `/${language}/`);
}

const START = { ar: /^البدء من الصفر/, en: /^Start blank/ } as const;
const NAME = { ar: "الاسم بالعربية", en: "Name in English" } as const;
const CREATE = { ar: "إنشاء الفعالية", en: "Create event" } as const;

/** Names the event that was started, takes the times it proposes, and makes it. Returns the event's own address. */
async function nameIt(page: Page, language: "ar" | "en", name: string): Promise<string> {
  await page.getByLabel(NAME[language], { exact: true }).fill(name);
  await page.getByRole("button", { name: CREATE[language] }).click();
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}\?step=look$/);
  return page.url().replace("?step=look", "");
}

test("a press on a template starts the event, which then holds its quests in Arabic", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const list = await eventsList(page, info.project.name, "ar");
  await page.setViewportSize(PHONE);
  await page.goto(`${list}/new`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("link", { name: START.ar })).toBeVisible();
  await expect(page.getByRole("link", { name: "نسخ فعالية" })).toBeVisible();
  for (const name of ["مؤتمر", "مهرجان", "فعالية جامعية", "فعالية الشركة"]) {
    // Each says how much it brings, so nobody has to open it to know.
    await expect(
      page.getByRole("link", { name: new RegExp(`^${name}.*مهام: \\d+ · الجوائز: \\d+`) }),
    ).toBeVisible();
  }
  await expectNoSidewaysScroll(page);

  await page.getByRole("link", { name: /^مهرجان/ }).click();
  await expect(page).toHaveURL(/\/new\?step=basics&template=festival$/);
  await expectNoSidewaysScroll(page);
  const event = await nameIt(page, "ar", "مهرجان الرياض");

  await page.goto(`${event}/quests`);
  await expect(page.getByText("على المسارح").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("تحدّي الرقص").filter({ visible: true }).first()).toBeVisible();
  await page.goto(`${event.replace("/ar/", "/en/")}/rewards`);
  await expect(page.getByText("Backstage tour").filter({ visible: true }).first()).toBeVisible();
});

test("the same templates read in English, and Start blank makes an event with no quests", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const list = await eventsList(page, info.project.name, "en");
  await page.goto(`${list}/new`);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.getByRole("link", { name: /^Conference.*Quests: \d+ · Rewards: \d+/ }).click();
  const conference = await nameIt(page, "en", "Tech Conference");
  await page.goto(`${conference}/quests`);
  await expect(page.getByText("Start your day").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Check in").filter({ visible: true }).first()).toBeVisible();

  await page.goto(`${list}/new`);
  await page.getByRole("link", { name: START.en }).click();
  const plain = await nameIt(page, "en", "Plain Meetup");
  const answer = await page.request.get(
    `${new URL(plain).pathname.replace("/en/", "/v1/")}/quests`,
  );
  expect(answer.status()).toBe(200);
  const { categories } = (await answer.json()) as { categories: { quests: unknown[] }[] };
  expect(categories.flatMap((category) => category.quests)).toEqual([]);
});

test("the guided setup fills an empty draft from a template after a confirmation", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await openBuilder(page, info.project.name);
  const { organizerId, eventId } = await makeEvent(page, { en: "Campus Day" });
  const event = `/en/organizers/${organizerId}/events/${eventId}`;

  await page.goto(`${event}/setup`);
  await expect(page.getByRole("heading", { name: "Start from a template" })).toBeVisible();
  const card = page.getByRole("button", { name: /^Campus event/ });
  await card.click();
  const dialog = page.getByRole("alertdialog", { name: "Apply the Campus event template?" });
  await expect(dialog).toContainText(
    "The template also sets the features it lists, the accent color and the screen layout; the rest of the features stay as they are.",
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card).toBeFocused();
  await card.click();
  await dialog.getByRole("button", { name: "Apply template" }).click();
  await expect(page.getByText("The Campus event template is set up.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Start from a template" })).toHaveCount(0);

  await page.goto(`${event}/quests`);
  await expect(page.getByText("Visit the library").filter({ visible: true }).first()).toBeVisible();
  // It has quests now, so a template can no longer start it.
  await page.goto(`${event}/setup`);
  await expect(page.getByLabel("Name in English", { exact: true })).toHaveValue("Campus Day");
  await expect(page.getByRole("heading", { name: "Start from a template" })).toHaveCount(0);
});
