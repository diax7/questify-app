import { expect, type Locator, type Page } from "@playwright/test";

/*
 * The Quests page in Arabic, as `openBuilder` opens it: the forms of a quest and of a category, and their rows on the trail.
 * The check of a form fills it through these steps; a check that only needs a quest makes it with `makeQuest`
 * (`new-event.ts`).
 */

const ADD_QUEST = "إضافة مهمة";
const ADD_CATEGORY = "إضافة فئة";

/** The parts of a form that most people leave folded. */
export const PLACE_TIME = "المكان والوقت";
export const MORE_OPTIONS = "خيارات إضافية";

/** Every kind of quest by the name on its card. */
export const KINDS = {
  scan_qr: "مسح رمز QR",
  enter_code: "إدخال رمز",
  passport: "بطاقة أختام",
  quiz: "أسئلة",
  vote: "تصويت",
  survey: "استبيان",
  challenge: "يؤكدها مشغّل",
  game: "لعبة مصغّرة",
  meet: "تعارف",
  share: "مشاركة",
  location: "تسجيل حضور في مكان",
} as const;

/** Presses until the drawer is open: a press before the page can hear it does nothing. */
async function pressedOpen(press: Locator, drawer: Locator): Promise<Locator> {
  await expect(async () => {
    if (!(await drawer.isVisible())) {
      await press.click({ timeout: 1000 });
    }
    await expect(drawer).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 30_000 });
  return drawer;
}

const drawerNamed = (page: Page, name: string): Locator =>
  page.getByRole("dialog", { name, exact: true });

const addPress = (page: Page, name: string): Locator =>
  page.getByRole("main").getByRole("button", { name, exact: true }).first();

/** The form of a new quest at its first step, where its kind is chosen. */
export const openKinds = (page: Page): Promise<Locator> =>
  pressedOpen(addPress(page, ADD_QUEST), drawerNamed(page, ADD_QUEST));

/** The form of a new quest of this kind with its name, ready for what the kind needs. */
export async function newQuest(
  page: Page,
  kind: keyof typeof KINDS,
  title: string,
): Promise<Locator> {
  const form = await openKinds(page);
  await form.getByRole("button", { name: KINDS[kind], exact: true }).click();
  await form.getByRole("textbox", { name: "العنوان بالعربية" }).fill(title);
  return form;
}

/** Presses the button that sends a new quest. */
export const pressAdd = (form: Locator): Promise<void> =>
  form.getByRole("button", { name: ADD_QUEST, exact: true }).click();

/** Sends a new quest; its form closes once the server has it. */
export async function addQuest(form: Locator): Promise<void> {
  await pressAdd(form);
  await expect(form).toHaveCount(0);
}

/** Saves a quest or a category of a draft; its form closes once the server has it. */
export async function save(form: Locator): Promise<void> {
  await form.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(form).toHaveCount(0);
}

/** The form of one more category with its name. The trail ends with the way to it, also before the first quest. */
export async function newCategory(page: Page, name: string): Promise<Locator> {
  const form = await pressedOpen(addPress(page, ADD_CATEGORY), drawerNamed(page, ADD_CATEGORY));
  await form.getByRole("textbox", { name: "الاسم بالعربية" }).fill(name);
  return form;
}

/** Sends a new category; its form closes once the server has it and its rules. */
export async function addCategory(form: Locator): Promise<void> {
  await form.getByRole("button", { name: ADD_CATEGORY, exact: true }).click();
  await expect(form).toHaveCount(0);
}

const stops = (page: Page): Locator => page.getByRole("main").getByRole("listitem");

/** A quest's row on the trail. */
export const questRow = (page: Page, title: string): Locator =>
  stops(page).filter({ has: page.getByRole("link", { name: title, exact: true }) });

/** A category on the trail: its name and its rules. Its quests are the rows after it. */
export const categoryRow = (page: Page, name: string): Locator =>
  stops(page).filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });

/** The form of a quest or a category that is there, opened by its name on the trail. */
export const openForm = (page: Page, name: string): Promise<Locator> =>
  pressedOpen(
    page.getByRole("main").getByRole("link", { name, exact: true }),
    drawerNamed(page, name),
  );

/** Unfolds a part of a form, unless it stands open already. */
export async function openFold(form: Locator, name: string): Promise<void> {
  const head = form.locator("summary", { hasText: name });
  if ((await head.locator("..").getAttribute("open")) === null) {
    await head.click();
  }
}

/** The Arabic words of one line of a list in the form, by what the line is called: an option, an answer, a step. */
export const lineIn = (form: Locator, name: string): Locator =>
  form
    .getByRole("group", { name, exact: true })
    .getByRole("textbox", { name: "العربية", exact: true });
