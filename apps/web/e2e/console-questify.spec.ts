import { expect, test, type Locator, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CHANGED_MEANWHILE, colleague, heldBy } from "#e2e/colleague.ts";
import { expectModal, openFromMenu } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's Questify quests (T-403c, FR-710, FR-711): the seeded quests show as players meet them; an admin makes a
 * campaign, is told in words why a start in the past cannot be published, moves the start, publishes, adds a quest, sees
 * every wrong number at once, and retires the quest after one question, which moves it to the past ones. Before a press
 * the page says what goes out, from when and what stays behind; a button names what it changes. What a colleague changed
 * meanwhile is neither saved over nor published unseen. The database is shared by the desktop and phone runs, so each run
 * makes campaigns of its own. Desktop and phone.
 */

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function asAdmin(page: Page, project: string): Promise<void> {
  await openBuilder(page, project);
  const eventId = page.url().split("/").at(-2) ?? "";
  expect((await page.request.post(`${CONTROL}/make-admin`, { data: { eventId } })).status()).toBe(
    204,
  );
}

/** A time `days` from now as a date-time field's value (read as Saudi time by the page). */
const inDays = (days: number): string =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 16);

const row = (where: Page | Locator, title: string): Locator =>
  where.getByRole("listitem").filter({ hasText: title });

/** Every publish the page asks for, so a question that is left can be shown to have sent none. */
function publishCalls(page: Page): string[] {
  const calls: string[] = [];
  page.on("request", (sent) => {
    if (sent.method() === "POST" && sent.url().endsWith("/publish")) {
      calls.push(sent.url());
    }
  });
  return calls;
}

/** Makes a campaign on the English page and gives its part of the page. One of the two names is enough (ADR-898). */
async function newCampaign(page: Page, name: string): Promise<Locator> {
  await page.getByRole("button", { name: "New campaign" }).click();
  await page.getByLabel("Campaign name in English", { exact: true }).fill(name);
  await page.getByLabel("Starts (Saudi time)", { exact: true }).fill(inDays(1));
  await page.getByLabel("Ends (Saudi time)", { exact: true }).fill(inDays(30));
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  return page.getByRole("region", { name });
}

test("an admin builds a campaign, hears why it cannot publish yet, publishes it and retires a quest", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console");
  await openFromMenu(page, "مهام Questify");
  await expect(page.getByRole("heading", { name: "مهام Questify", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const always = page.getByRole("region", { name: "المهام الدائمة" });
  const drawer = page.getByRole("dialog");

  // A seeded quest says what it takes and what it pays. Players have it, so what it counts is only said.
  const seeded = row(always, "شارك في 3 فعاليات");
  await expect(row(always, "العب في مدينتين")).toContainText("المدن: 2");
  await expect(seeded).toContainText("الفعاليات: 3");
  await expect(seeded).toContainText(/المنجزون: \d+/);
  await expect(seeded).toContainText("+300 XP");
  await expectNoSidewaysScroll(page);
  await seeded.getByRole("link").click();
  await expect(drawer.getByRole("heading", { name: "تعديل المهمة" })).toBeVisible();
  await expect(drawer.getByRole("group", { name: "في التطبيق" })).toContainText("0 من 3");
  await expect(drawer.getByRole("combobox")).toHaveCount(0);
  await expect(drawer.getByLabel("الهدف", { exact: true })).toHaveCount(0);
  // The button says that players have it already, and that what was paid stays as it is; nothing is saved here.
  await drawer.getByLabel("الخبرة (XP)", { exact: true }).fill("350");
  await expect(
    drawer.getByRole("button", { name: "تحديث المهمة الجارية", exact: true }),
  ).toHaveAccessibleDescription(/\+300\sXP ثم \u200E?\+350\sXP من الآن، وما مُنح يبقى كما هو$/);
  await expectNoSidewaysScroll(page);
  await page.keyboard.press("Escape");
  const question = page.getByRole("alertdialog");
  await question.getByRole("button", { name: "تجاهل" }).click();
  await expect(drawer).toHaveCount(0);

  // "Set your interests" (T-407c) is met or not: it has no number to reach.
  await expect(row(always, "اختر اهتماماتك")).toContainText("اختيار الاهتمامات");

  // A draft may start in the past, but it cannot be published like that.
  await page.getByRole("button", { name: "حملة جديدة" }).click();
  const name = `موسم الشتاء ${info.project.name}`;
  await drawer.getByRole("button", { name: "حفظ المسودة", exact: true }).click();
  await expect(drawer.getByLabel("اسم الحملة بالعربية", { exact: true })).toBeFocused();
  await expect(drawer.getByText("أدخل وقت بداية صحيحًا.")).toBeVisible();
  await drawer.getByLabel("اسم الحملة بالعربية", { exact: true }).fill(name);
  await drawer.getByLabel("اسم الحملة بالإنجليزية", { exact: true }).fill("Winter season");
  await drawer.getByLabel("(بتوقيت السعودية)").first().fill(inDays(-2));
  await drawer.getByLabel("(بتوقيت السعودية)").last().fill(inDays(30));
  await drawer.getByRole("button", { name: "حفظ المسودة", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  const campaign = page.getByRole("region", { name });
  await expect(campaign.getByText("مسودة", { exact: true })).toBeVisible();
  const calls = publishCalls(page);
  const publish = campaign.getByRole("button", { name: "نشر الحملة" });
  await expect(
    campaign.getByText("مضى وقت البداية. اختر وقتًا مستقبليًا ثم انشر.", { exact: true }),
  ).toBeVisible();
  await expect(publish).toHaveCount(0);

  // What is said there leads to the time itself.
  await campaign.getByRole("button", { name: /^تعديل الحملة/ }).click();
  await drawer.getByLabel("(بتوقيت السعودية)").first().fill(inDays(1));
  await drawer.getByRole("button", { name: "حفظ المسودة", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  // Publishing asks first: cancel sends nothing, the confirm button sends the one call.
  await publish.click();
  await expect(question).toContainText(`نشر «${name}»؟`);
  await expect(question).toContainText("لا يمكن التراجع عن النشر.");
  await question.getByRole("button", { name: "إلغاء" }).click();
  await expect(question).toHaveCount(0);
  expect(calls).toHaveLength(0);
  await publish.click();
  await question.getByRole("button", { name: "نشر الحملة" }).click();
  await expect(page.getByText("نُشرت الحملة.")).toBeVisible();
  await expect(campaign.getByText("مجدولة", { exact: true })).toBeVisible();
  await expect(publish).toHaveCount(0);
  expect(calls).toHaveLength(1);

  // A quest for the campaign: every wrong number is named at once, before anything is sent.
  await campaign.getByRole("button", { name: "مهمة جديدة" }).click();
  await drawer.getByLabel("عنوان المهمة بالعربية", { exact: true }).fill("العب في 4 مدن");
  await drawer.getByLabel("عنوان المهمة بالإنجليزية", { exact: true }).fill("Play in 4 cities");
  await expect(drawer.locator('option[value="interests_set"]')).toHaveCount(0);
  await drawer.getByLabel("ما تحسبه المهمة").selectOption("cities");
  await drawer.getByLabel("الهدف", { exact: true }).fill("0");
  await drawer.getByLabel("الخبرة (XP)", { exact: true }).fill("10001");
  await drawer.getByRole("button", { name: "حفظ وإظهار", exact: true }).click();
  await expect(drawer.getByText("الهدف عدد صحيح من 1 إلى 1,000.")).toBeVisible();
  await expect(drawer.getByText("الخبرة عدد صحيح من 1 إلى 10,000.")).toBeVisible();
  // Typed on an Arabic keyboard: the digits are digits.
  await drawer.getByLabel("الهدف", { exact: true }).fill("٤");
  await expect(drawer.getByLabel("الهدف", { exact: true })).toHaveValue("4");
  await drawer.getByLabel("الخبرة (XP)", { exact: true }).fill("٥٠");
  await expect(drawer.getByRole("group", { name: "في التطبيق" })).toContainText("+50 XP");
  // Its campaign is published, so players get it for good: that is asked once.
  await drawer.getByRole("button", { name: "حفظ وإظهار", exact: true }).click();
  await expect(question).toContainText("إظهار «العب في 4 مدن» للاعبين؟");
  await question.getByRole("button", { name: "حفظ وإظهار" }).click();
  await expect(drawer).toHaveCount(0);
  const quest = row(campaign, "العب في 4 مدن");
  await expect(quest).toContainText("المدن: 4");
  await expect(quest).toContainText("+50 XP");
  await expectNoSidewaysScroll(page);

  // Retiring asks first and is permanent: the quest is among the past ones, and only to be read.
  await quest.getByRole("button", { name: "إجراءات أخرى: العب في 4 مدن" }).click();
  await page.getByRole("menuitem", { name: "إيقاف المهمة" }).click();
  await expect(question).toContainText("إيقاف «العب في 4 مدن» نهائيًا؟");
  await question.getByRole("button", { name: "إيقاف المهمة" }).click();
  await expect(page.getByText("أُوقفت المهمة.")).toBeVisible();
  await expect(quest).toHaveCount(0);
  await page.getByRole("button", { name: "السابقة" }).click();
  const retired = row(page, "العب في 4 مدن").filter({ hasText: name });
  await expect(retired).toBeVisible();
  await expect(retired.getByRole("button")).toHaveCount(0);
  await expect(retired.getByRole("link")).toHaveCount(0);
  await expectNoSidewaysScroll(page);
});

test("in English publishing says how many quests go out, from when, and which draft stays behind", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/questify");
  const name = `Spring ${info.project.name}`;
  const campaign = await newCampaign(page, name);
  const drawer = page.getByRole("dialog");
  await expect(campaign.getByText("No quests yet")).toHaveCount(1);

  // One quest for players and one that is still a draft; players see neither before the campaign is published.
  for (const [title, shown] of [
    ["Play in 6 cities", true],
    ["Play in 7 cities", false],
  ] as const) {
    await campaign.getByRole("button", { name: "New quest" }).click();
    await expect(drawer.getByText(name, { exact: true })).toBeVisible();
    await drawer.getByLabel("Quest title in English", { exact: true }).fill(title);
    await drawer.getByLabel("Target", { exact: true }).fill("6");
    await drawer.getByLabel("XP", { exact: true }).fill("50");
    await drawer.getByLabel("Shown to players", { exact: true }).setChecked(shown);
    const save = drawer.getByRole("button", { name: "Save draft", exact: true });
    await expect(save).toHaveAccessibleDescription(`${title} Players don't see it yet`);
    await save.click();
    await expect(drawer).toHaveCount(0);
  }
  await expect(row(campaign, "Play in 7 cities")).toContainText("Draft");
  await expect(row(campaign, "Play in 6 cities")).not.toContainText("Draft");

  const publish = campaign.getByRole("button", { name: "Publish campaign" });
  // A name and a time stand in marks of their own (U+2068, U+2069), so that no other direction mixes with theirs.
  await expect(publish).toHaveAccessibleDescription(
    /^1 quest from .+ Not included: \u2068?Play in 7 cities\u2069?$/,
  );
  await publish.click();
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText(`Publish “${name}”?`);
  await expect(question).toContainText("Publishing can't be undone.");
  await expect(question).toContainText("1 quest from");
  await expect(question).toContainText(/Not included: \u2068?Play in 7 cities/);
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);

  // A new quest asks for its XP; there is no gems field any more. What was typed is not lost by mistake.
  await campaign.getByRole("button", { name: "New quest" }).click();
  await drawer.getByLabel("XP", { exact: true }).fill("50");
  await expect(drawer.getByLabel(/gems/i)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog")).toBeVisible();
});

type Written = Readonly<{
  id: string;
  status: string;
  name: Readonly<Record<"ar" | "en", string>>;
  quests: readonly Readonly<{
    id: string;
    title: Readonly<Record<"ar" | "en", string>>;
    xp: number;
  }>[];
}>;

const cities = (title: string, xp: number, position: number) => ({
  metric: "cities",
  target: 4,
  title: { ar: "", en: title },
  xp,
  position,
  status: "active",
});

test("a quest is not saved over a colleague's change, and nothing is published that the question did not name", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/questify");
  const name = `Autumn ${info.project.name}`;
  const campaign = await newCampaign(page, name);
  const now = async () =>
    (await heldBy<{ campaigns: readonly Written[] }>(page, "/questify")).campaigns.find(
      (one) => one.name.en === name && one.status !== "retired",
    );
  const { id: campaignId = "" } = (await now()) ?? {};
  const add = (quest: object) =>
    colleague(page, "POST", "/questify/quests", { campaignId, ...quest });
  await add(cities("Play in 4 cities", 50, 1));
  await page.reload();

  // They raise the XP while its title is typed here: theirs comes into the open form, and one Save more takes both.
  const drawer = page.getByRole("dialog");
  await row(campaign, "Play in 4 cities").getByRole("link").click();
  const title = drawer.getByLabel("Quest title in English", { exact: true });
  const save = drawer.getByRole("button", { name: "Save draft", exact: true });
  await title.fill("Four cities");
  const quest = (await now())?.quests[0];
  await colleague(page, "PUT", `/questify/quests/${quest?.id}`, cities("Play in 4 cities", 500, 1));
  await save.click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(drawer.getByLabel("XP", { exact: true })).toHaveValue("500");
  await expect(title).toHaveValue("Four cities");
  expect((await now())?.quests).toMatchObject([{ title: { en: "Play in 4 cities" }, xp: 500 }]);
  await save.click();
  await expect(drawer).toHaveCount(0);
  expect((await now())?.quests).toMatchObject([{ title: { en: "Four cities" }, xp: 500 }]);

  // They add a quest while the question stands: it named one, so none goes out until it has named both.
  const calls = publishCalls(page);
  const publish = campaign.getByRole("button", { name: "Publish campaign" });
  const question = page.getByRole("alertdialog");
  await publish.click();
  await expect(question).toContainText("1 quest from");
  await add(cities("Their quest", 10_000, 2));
  await question.getByRole("button", { name: "Publish campaign" }).click();
  await expect(question).toHaveCount(0);
  await expect(row(campaign, "Their quest")).toBeVisible();
  expect(calls).toHaveLength(0);
  expect((await now())?.status).toBe("draft");
  await publish.click();
  await expect(question).toContainText("2 quests from");
  await question.getByRole("button", { name: "Publish campaign" }).click();
  await expect(page.getByText("Campaign published.")).toBeVisible();
  expect(calls).toHaveLength(1);
  await colleague(page, "POST", `/questify/campaigns/${campaignId}/retire`);
});

test("Escape closes the publish dialog, sends nothing, and the page cannot take focus while it is open", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/questify");
  const campaign = await newCampaign(page, `Summer ${info.project.name}`);
  const calls = publishCalls(page);
  const publish = campaign.getByRole("button", { name: "Publish campaign" });
  await publish.click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await expectModal(page, page.getByRole("alertdialog"));
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(publish).toBeFocused();
  expect(calls).toHaveLength(0);
});

test("an organizer who is not a Questify admin does not find the page", async ({ page }, info) => {
  await openBuilder(page, info.project.name);
  const response = await page.goto("/ar/console/questify");
  expect(response?.status()).toBe(404);
});
