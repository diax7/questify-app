import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openMore } from "#e2e/nav.ts";
import { CONTROL_PORT, WEB_ORIGIN } from "#e2e/paths.ts";

const ORIGIN = WEB_ORIGIN;
const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

type Setup = { currentStep: number; steps: string[]; finished: boolean; updatedAt: string | null };

/** Reads the event's saved setup as the signed-in organizer, through the web origin. */
async function savedSetup(page: Page, eventUrl: string): Promise<Setup> {
  const ids = /organizers\/([0-9a-f-]{36})\/events\/([0-9a-f-]{36})/.exec(eventUrl);
  const response = await page.request.fetch(`/v1/organizers/${ids?.[1]}/events/${ids?.[2]}/setup`, {
    headers: { origin: ORIGIN },
  });
  expect(response.status()).toBe(200);
  return ((await response.json()) as { setup: Setup }).setup;
}

async function control(page: Page, path: string, data: object): Promise<void> {
  const answer = await page.request.post(`${CONTROL}${path}`, { data });
  expect(answer.status(), await answer.text()).toBeLessThan(300);
}

/** The progress bar of the wizard, which says which of the ten steps is open. */
const stepBar = (page: Page) => page.getByRole("progressbar", { name: "تقدّم الإعداد" });

/** The name of the open step, which is the page's title. */
const stepTitle = (page: Page, name: string) => page.getByRole("heading", { name, level: 1 });

/** Presses a line of the setup's own "⋯" menu. */
async function chooseInSetup(page: Page, name: string): Promise<void> {
  await (await openMore(page, "الإعداد الموجّه")).getByRole("menuitem", { name }).click();
}

const EXPLAIN = "اشرح لي هذه الصفحة";

/** Presses "Explain this" of the open page: a button beside its title, or a line of its "⋯" menu. */
async function explain(page: Page): Promise<void> {
  const main = page.getByRole("main");
  const link = main.getByRole("link", { name: EXPLAIN });
  await expect(link.or(main.getByRole("button", { name: /^إجراءات أخرى/ })).first()).toBeVisible();
  if (await link.isVisible()) {
    await link.click();
    return;
  }
  await (await openMore(page)).getByRole("menuitem", { name: EXPLAIN }).click();
}

/**
 * The guided setup, in Arabic (T-605, FR-1751 to FR-1756, FR-1846): the menu of the event's page opens it; a step is
 * decided or skipped and saved as it moves; leaving and coming back opens the same step; the ten steps open from a list;
 * an add-on that is not open yet is asked for, and leads to its page once it is; skipping the whole setup asks first and
 * keeps every default; opening it again starts at the first step.
 */
test("walks the guided setup, resumes at the saved step and keeps the defaults of skipped ones", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");
  const eventId = eventUrl.split("/").at(-1) ?? "";
  const openSetup = async () => {
    await page.goto(eventUrl);
    const menu = await openMore(page, "ملتقى نجد");
    await menu.getByRole("menuitem", { name: "الإعداد الموجّه" }).click();
  };

  await openSetup();
  await expect(stepTitle(page, "الأساسيات والوصول")).toBeVisible();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "1");
  await expect(page.getByRole("button", { name: "رجوع" })).toHaveCount(0);

  await page.getByRole("button", { name: "متابعة" }).click();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "2");
  await expect(stepTitle(page, "قواعد الانضمام")).toBeFocused();
  await page.getByRole("button", { name: "تخطي الخطوة" }).click();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "3");
  const early = await savedSetup(page, eventUrl);
  expect(early).toMatchObject({ currentStep: 3, finished: false });
  expect(early.steps.slice(0, 3)).toEqual(["done", "skipped", "open"]);

  await page.getByRole("button", { name: "كل الخطوات" }).click();
  const list = page.getByRole("dialog", { name: "خطوات الإعداد" });
  await expect(list.getByRole("button", { name: /^فتح: / })).toHaveCount(10);
  await expect(list.getByRole("listitem").first()).toContainText("مكتملة");
  await list.getByRole("button", { name: "فتح: المشغّلون والشاشات" }).click();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "6");

  const screen = page.getByRole("listitem").filter({ hasText: "الشاشة الكبيرة" });
  const ask = page.getByRole("button", { name: "طلبها من Questify: الشاشة الكبيرة" });
  await expect(screen).toContainText("غير متاحة لك بعد");
  await expect(ask).toBeVisible();
  const more = await openMore(page, "الشاشة الكبيرة");
  await expect(more.getByRole("menuitem", { name: "تواصل معنا" })).toHaveAttribute(
    "href",
    "/ar/contact",
  );

  await page.goto(`${eventUrl}/setup`);
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "6");
  await expect(ask).toBeVisible();
  await control(page, "/addon", { eventId, feature: "bigScreen" });
  await page.reload();
  await expect(screen).toContainText("تعمل");
  await expect(screen.getByRole("link", { name: "المشاهد", exact: true })).toHaveAttribute(
    "href",
    /\/big-screen$/,
  );
  await expect(ask).toHaveCount(0);

  await chooseInSetup(page, "تخطي الإعداد الموجّه");
  const asking = page.getByRole("alertdialog", { name: "تخطي الإعداد الموجّه؟" });
  await asking.getByRole("button", { name: "إلغاء" }).click();
  expect((await savedSetup(page, eventUrl)).finished).toBe(false);
  await chooseInSetup(page, "تخطي الإعداد الموجّه");
  await asking.getByRole("button", { name: "تخطي الكل" }).click();
  await expect(page).toHaveURL(eventUrl);
  const skipped = await savedSetup(page, eventUrl);
  expect(skipped.finished).toBe(true);
  expect(skipped.steps.slice(0, 2)).toEqual(["done", "skipped"]);
  expect(skipped.steps).not.toContain("open");

  // Opened again it starts over; what was decided stays until a step is decided anew.
  await openSetup();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "1");
  expect((await savedSetup(page, eventUrl)).finished).toBe(true);
  await page.getByRole("button", { name: "متابعة" }).click();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "2");
  expect(await savedSetup(page, eventUrl)).toMatchObject({ finished: false, currentStep: 2 });
});

/**
 * "Explain this" (FR-1756): a Build page opens its step alone, without the progress or the other steps, and Done
 * returns to the page. The interview's saved progress is not touched.
 */
test("opens one step alone from a build page and returns to it", async ({ page }, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");

  await page.goto(`${eventUrl}/rewards`);
  await explain(page);
  await expect(page).toHaveURL(/\/setup\?step=rewards&only=1&from=rewards$/);
  await expect(stepTitle(page, "الجوائز")).toBeVisible();
  await expect(stepBar(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "كل الخطوات" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "تخطي الخطوة" })).toHaveCount(0);
  await page.getByRole("link", { name: "إنهاء" }).click();
  await expect(page).toHaveURL(`${eventUrl}/rewards`);
  expect(await savedSetup(page, eventUrl)).toMatchObject({
    currentStep: 1,
    updatedAt: null,
    finished: false,
  });
});

/** The other pages explain themselves with the step that holds their switches or their fields (FR-1756). */
test("opens the step of the details, maps, agenda, prizes and operators pages and returns", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");

  for (const [slug, step] of [
    ["details", "basics"],
    ["maps", "look"],
    ["sessions", "look"],
    ["prizes", "rewards"],
    ["operators", "screens"],
  ] as const) {
    await page.goto(`${eventUrl}/${slug}`);
    await explain(page);
    await expect(page).toHaveURL(new RegExp(`/setup\\?step=${step}&only=1&from=${slug}$`));
    await expect(stepBar(page)).toHaveCount(0);
    await page.getByRole("link", { name: "إنهاء" }).click();
    await expect(page).toHaveURL(`${eventUrl}/${slug}`);
  }
});

/**
 * A text a Questify admin changed in the translation store shows in the wizard without a release (FR-1757); a change that
 * drops a placeholder, or a blank one, is ignored and the shipped text stays (FR-1768).
 */
test("shows the text an admin changed and ignores one that is not usable", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");
  await control(page, "/translation", {
    key: "wizard.sponsors.name",
    ar: "الداعمون",
    en: "Backers",
  });
  await control(page, "/translation", { key: "wizard.quests.name", ar: "التحديات" });

  await expect(async () => {
    await page.goto(`${eventUrl}/setup?step=sponsors`);
    await expect(stepTitle(page, "الداعمون")).toBeVisible({ timeout: 4_000 });
  }).toPass({ timeout: 40_000 });

  await page.goto(`${eventUrl}/setup?step=quests`);
  await expect(stepTitle(page, "المهام")).toBeVisible();
});

/**
 * Every step is shown from a fresh read of the event, so going Back to a step shows its switches as they were left
 * (not as the wizard first read them), and a step with edits not yet saved asks before Continue, Skip or Back drop them.
 */
test("shows a step's switches as left after Back and asks before dropping unsaved edits", async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");

  await page.goto(`${eventUrl}/setup?step=quests`);
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "3");
  const games = page.getByRole("checkbox", { name: "إظهار الألعاب المصغّرة في التطبيق" });
  await expect(games).toBeChecked();
  await games.uncheck();
  await expect(games).toHaveAttribute("aria-busy", "false");
  await expect(games).not.toBeChecked();
  await page.getByRole("button", { name: "متابعة" }).click();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "4");
  await page.getByRole("button", { name: "رجوع" }).click();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "3");
  await expect(games).not.toBeChecked();

  await page.goto(`${eventUrl}/setup?step=basics`);
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "1");
  const nameEn = page.getByLabel("الاسم بالإنجليزية", { exact: true });
  await nameEn.fill("Najd Meetup");
  await page.getByRole("button", { name: "متابعة" }).click();
  const asking = page.getByRole("alertdialog", { name: "تجاهل التغييرات غير المحفوظة؟" });
  await asking.getByRole("button", { name: "إلغاء" }).click();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "1");
  await expect(nameEn).toHaveValue("Najd Meetup");

  await page.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(page.getByText("حُفظت", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "متابعة" }).click();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "2");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  // Who can join is a switch, saved as it is pressed: going on loses nothing and asks nothing. While nobody is on the guest
  // list, the way to add people stands in its place.
  const guests = page.getByRole("checkbox", { name: "المدعوون في القائمة فقط" });
  await expect(guests).toHaveCount(0);
  await page.getByRole("button", { name: "إضافة مدعوين" }).click();
  const added = page.getByRole("dialog", { name: "إضافة مدعوين" });
  await added
    .getByLabel("أرقام جوال سعودية أو عناوين بريد، واحد في كل سطر")
    .fill("guest@example.com");
  await added.getByRole("button", { name: "إضافة إلى القائمة" }).click();
  await expect(added).toHaveCount(0);
  await guests.check();
  await expect(guests).toHaveAttribute("aria-busy", "false");
  await page.getByRole("button", { name: "تخطي الخطوة" }).click();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "3");
  await page.getByRole("button", { name: "رجوع" }).click();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "2");
  await expect(guests).toBeChecked();

  await page.getByRole("button", { name: "رجوع" }).click();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "1");
  await nameEn.fill("Not kept");
  await page.getByRole("button", { name: "تخطي الخطوة" }).click();
  await asking.getByRole("button", { name: "تجاهل", exact: true }).click();
  await expect(stepBar(page)).toHaveAttribute("aria-valuenow", "2");
  await page.getByRole("button", { name: "رجوع" }).click();
  await expect(nameEn).toHaveValue("Najd Meetup");

  // Skipping all of it would drop them too: its question says so, and the hurried Enter keeps them.
  await nameEn.fill("Not saved yet");
  await chooseInSetup(page, "تخطي الإعداد الموجّه");
  const skipping = page.getByRole("alertdialog", { name: "تخطي الإعداد الموجّه؟" });
  await expect(skipping).toContainText("لم تحفظ تغييراتك في هذه الخطوة");
  await expect(skipping.getByRole("button", { name: "إلغاء" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(skipping).toHaveCount(0);
  await expect(nameEn).toHaveValue("Not saved yet");
});

/** The review's list of a step that stands alone opens another step alone and saves nothing (FR-1756). */
test("opens a step from the single-step review without saving progress", async ({ page }, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const eventUrl = page.url().replace(/\/quests$/, "");

  await page.goto(`${eventUrl}/setup?step=review&only=1`);
  await expect(stepTitle(page, "البروفة والمراجعة")).toBeVisible();
  await expect(stepBar(page)).toHaveCount(0);
  await page.getByText("خطوات الإعداد", { exact: true }).click();
  await page.getByRole("button", { name: "فتح: الأساسيات والوصول" }).click();
  await expect(page).toHaveURL(/\/setup\?step=basics&only=1$/);
  await expect(stepTitle(page, "الأساسيات والوصول")).toBeVisible();
  expect(await savedSetup(page, eventUrl)).toMatchObject({
    currentStep: 1,
    updatedAt: null,
    finished: false,
  });
});
