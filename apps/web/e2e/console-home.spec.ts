import { expect, test, type Page } from "@playwright/test";
import { MESSAGES, QUESTIFY_HOME_BLOCKS, type Language } from "@questify/shared";
import { openBuilder } from "#e2e/builder.ts";
import { CHANGED_MEANWHILE, colleague, heldBy } from "#e2e/colleague.ts";
import { openMore, openPageMenu } from "#e2e/nav.ts";
import { API_ORIGIN, CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;
const API = API_ORIGIN;
const DEFAULT_ORDER = [
  "banner",
  "notices",
  "code",
  "account",
  "operator",
  "invitations",
  "streak",
  "dailyChallenge",
  "dailyWord",
  "events",
  "quests",
];

/**
 * The console's Questify home editor (T-713, FR-1838), English and Arabic: the blocks move and hide, the always-shown ones
 * have a lock in the switch's place, nothing reaches the apps before a save, a save reaches the public configuration at
 * once, and the last change can be undone. The banner's slides are written in a drawer and checked (a title, an https
 * link). The layout is one document for the platform, so only the desktop run edits it (the layout check walks the page on
 * both).
 */
async function asAdmin(page: Page, project: string): Promise<void> {
  await openBuilder(page, project);
  const eventId = page.url().split("/").at(-2) ?? "";
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** What any app downloads before it signs in: the blocks Questify home draws and its banner. */
async function published(page: Page): Promise<{ blocks: string[]; banner: unknown[] }> {
  const response = await page.request.get(`${API}/v1/config`);
  expect(response.status()).toBe(200);
  return ((await response.json()) as { questifyHome: { blocks: string[]; banner: unknown[] } })
    .questifyHome;
}

const blockRows = (page: Page) =>
  page.getByRole("list", { name: /^(Blocks|الأقسام)$/ }).getByRole("listitem");
/** The blocks' names, in the order the page lists them. */
const listed = (page: Page): Promise<string[]> =>
  blockRows(page).locator("strong, a").allTextContents();
const named = (blocks: readonly string[], language: Language): string[] =>
  blocks.map((block) => {
    const known = QUESTIFY_HOME_BLOCKS.find((entry) => entry.block === block);
    return known === undefined ? block : MESSAGES[known.title][language];
  });

/** Puts back what a test and its colleague changed, whatever state it ended in. */
let putBack: (() => Promise<void>) | undefined;
test.afterEach(async () => {
  const restore = putBack;
  putBack = undefined;
  await restore?.();
});

test("blocks move and hide, a save reaches the apps at once, and the last change is undone", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "the layout is one document for the platform");
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/home");
  await expect(page.getByRole("heading", { name: "Questify home", level: 1 })).toBeVisible();

  await expect(blockRows(page)).toHaveCount(11);
  expect(await listed(page)).toEqual(named(DEFAULT_ORDER, "en"));
  await expect(blockRows(page).getByRole("img", { name: "Always shown" })).toHaveCount(6);
  await expect(page.getByRole("checkbox", { name: "Show My events" })).toHaveCount(0);
  const streak = page.getByRole("checkbox", { name: "Show Daily streak" });
  await expect(streak).toBeChecked();
  const save = page.getByRole("button", { name: "Save", exact: true });
  await expect(save).toHaveCount(0);

  await (await openMore(page, "Daily word")).getByRole("menuitem", { name: "Move up" }).click();
  await streak.uncheck();
  const moved = DEFAULT_ORDER.map((block) =>
    block === "dailyChallenge" ? "dailyWord" : block === "dailyWord" ? "dailyChallenge" : block,
  );
  expect(await listed(page)).toEqual(named(moved, "en"));
  expect(await published(page)).toMatchObject({ blocks: DEFAULT_ORDER });

  await save.click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  expect((await published(page)).blocks).toEqual(moved.filter((block) => block !== "streak"));
  await page.reload();
  await expect(blockRows(page).nth(7)).toContainText("Daily word");
  await expect(streak).not.toBeChecked();

  await (await openPageMenu(page)).getByRole("menuitem", { name: "Undo the last change" }).click();
  await expect(page.getByText("Went back to the earlier version.")).toBeVisible();
  expect((await published(page)).blocks).toEqual(DEFAULT_ORDER);
  await expect.poll(() => listed(page)).toEqual(named(DEFAULT_ORDER, "en"));
  await expectNoSidewaysScroll(page);
});

test("the banner's slides are written and checked in a drawer, and undoing the change takes them away", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "the layout is one document for the platform");
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/home");
  const banner = blockRows(page).filter({ hasText: "Banner" });
  await expect(banner).toContainText("No slides");
  // An empty banner offers its first slide on the row, and the drawer opens with it.
  await banner.getByRole("button", { name: "Add slide" }).click();
  const drawer = page.getByRole("dialog", { name: "Banner slides" });
  const save = drawer.getByRole("button", { name: "Save", exact: true });
  await save.click();
  // Under the title of the slide it is about, where one of the two languages is enough.
  const slide = drawer.getByRole("region", { name: "Slide 1" });
  await expect(slide.getByRole("alert")).toHaveText("Write it in Arabic or English.");
  await expect(slide.getByLabel("Title (English)", { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );

  await drawer.getByLabel("Title (English)", { exact: true }).fill("Tickets are open");
  await drawer.getByLabel("Line under the title (English)").fill("Book before Friday");
  const tap = drawer.getByLabel("Tap opens");
  await expect(tap.locator("option")).toHaveText(["Nothing", "Web link"]);
  await tap.selectOption({ label: "Web link" });
  const link = drawer.getByLabel("Link", { exact: true });
  await link.fill("http://questify.example/tickets");
  await save.click();
  await expect(drawer.getByText("Enter a full link that starts with https.")).toBeVisible();
  await expect(link).toBeFocused();
  await link.fill("https://questify.example/tickets");
  await save.click();
  await expect(drawer).toBeHidden();
  await expect(banner).toContainText("Slides: 1");

  const shown = await published(page);
  expect(shown.banner).toMatchObject([
    {
      title: { en: "Tickets are open" },
      action: { type: "link", url: "https://questify.example/tickets" },
    },
  ]);

  // The way back stands in the message, right after the save.
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("Went back to the earlier version.")).toBeVisible();
  expect((await published(page)).banner).toEqual([]);
  await expect(banner).toContainText("No slides");
  await expectNoSidewaysScroll(page);
});

test("in Arabic the editor reads right to left and a block moves, saves and goes back", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "the layout is one document for the platform");
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/home");
  await expect(
    page.getByRole("heading", { name: "صفحة Questify الرئيسية", level: 1 }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(blockRows(page).getByRole("img", { name: "يظهر دائمًا" })).toHaveCount(6);

  await (await openMore(page, "تحدي اليوم")).getByRole("menuitem", { name: "نقل لأسفل" }).click();
  expect((await listed(page)).slice(7, 9)).toEqual(["كلمة اليوم", "تحدي اليوم"]);
  await page.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(page.getByText("حُفظت", { exact: true })).toBeVisible();
  expect((await published(page)).blocks.slice(7, 9)).toEqual(["dailyWord", "dailyChallenge"]);

  await (await openPageMenu(page)).getByRole("menuitem", { name: "التراجع عن آخر تغيير" }).click();
  await expect(page.getByText("عدنا إلى ما قبل التغيير.")).toBeVisible();
  expect((await published(page)).blocks).toEqual(DEFAULT_ORDER);
  await expectNoSidewaysScroll(page);
});

const slide = (en: string) => ({
  title: { ar: "", en },
  subtitle: { ar: "", en: "" },
  action: { type: "none" },
});

test("the order and the slides are two people's work: neither takes the other's back, and the same slides are said", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "the layout is one document for the platform");
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/home");
  await expect(blockRows(page)).toHaveCount(11);
  type Layout = { order: string[]; hidden: string[]; banner: { title: { en: string } }[] };
  const now = () => heldBy<Layout>(page, "/catalog/home-layout");
  const { order, hidden, banner } = await now();
  const theirs = (part: Partial<Layout>) =>
    colleague(page, "PUT", "/catalog/home-layout", { order, hidden, banner, ...part });
  putBack = () => theirs({});

  // The page knows nothing of their slide. Its own save is about the order, and leaves the slide where it is.
  await theirs({ banner: [slide("Theirs")] });
  await page.getByRole("checkbox", { name: "Show Daily streak" }).uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  expect(await now()).toMatchObject({ hidden: ["streak"], banner: [{ title: { en: "Theirs" } }] });

  // The same thing changed by two: nothing is sent, and what was arranged stands over theirs.
  await theirs({ hidden: ["quests"] });
  await page.getByRole("checkbox", { name: "Show Daily word" }).uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Show Daily word" })).not.toBeChecked();
  expect((await now()).hidden).toEqual(["quests"]);
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("checkbox", { name: "Show Daily word" })).toBeChecked();

  // A slide written while a colleague adds one: theirs comes first, and the next Save keeps both.
  const row = blockRows(page).filter({ hasText: "Banner" });
  await row.getByRole("button", { name: "Add slide" }).click();
  const drawer = page.getByRole("dialog", { name: "Banner slides" });
  await drawer.getByLabel("Title (English)", { exact: true }).fill("Mine");
  await theirs({ banner: [slide("Theirs")] });
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toBeHidden();
  expect((await now()).banner.map(({ title }) => title.en)).toEqual(["Theirs", "Mine"]);

  // "Undo" is about this page's own save: once somebody saved after it, nothing goes back.
  await theirs({ banner: [slide("Last")] });
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  expect((await now()).banner.map(({ title }) => title.en)).toEqual(["Last"]);
});
