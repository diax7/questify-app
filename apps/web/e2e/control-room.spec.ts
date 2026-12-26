import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openFromMenu, openMore } from "#e2e/nav.ts";
import { eventOf, makeQuest } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * The live control room (T-603), in Arabic: the evening's numbers with the pages behind them, who just finished what with
 * only a username, how many finished each quest, the Up next pin and a pause in a quest's menu, a flash quest launched
 * from its row; double points and an announcement in drawers over the room; what runs right now, with its end and the
 * button that ends it; the English page; and the switches that take an action away.
 */
const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

async function goLive(request: APIRequestContext, eventId: string): Promise<void> {
  const live = await request.post(`${CONTROL}/event-status`, { data: { eventId, status: "live" } });
  expect(live.status()).toBe(204);
}

/** The quests or what just happened: beside each other on a desktop, one at a time behind two buttons on a phone. */
async function pane(page: Page, name: string): Promise<Locator> {
  const button = page.getByRole("main").getByRole("button", { name, exact: true });
  const shown = page.getByRole("region", { name, exact: true });
  await expect(shown.or(button).first()).toBeVisible();
  if (await button.isVisible()) {
    await button.click();
  }
  await expect(shown).toBeVisible();
  return shown;
}

test("runs an event from the control room", async ({ page, request }, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const event = eventOf(page);
  const { eventId } = event;
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  await makeQuest(page, event, { ar: "الصقر الذهبي" }, { flash: true });
  const seeded = await request.post(`${CONTROL}/flagged`, {
    data: { eventId, usernames: [`falcon_${tag}`] },
  });
  expect(seeded.status()).toBe(204);
  await goLive(request, eventId);

  await page.goto(page.url().replace(/\/quests$/, ""));
  await openFromMenu(page, "غرفة التحكم");
  await expect(page.getByRole("heading", { name: "غرفة التحكم", level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/control$/);
  const room = page.url();
  const said = (text: string) => page.getByRole("status").filter({ hasText: text });

  const numbers = page.getByRole("list", { name: "أرقام مباشرة" });
  await expect(numbers.getByRole("link", { name: /^اللاعبون: 1( |$)/ })).toBeVisible();
  // The flagged case waits in the Inbox, so its number holds it.
  await expect(numbers.getByRole("link", { name: "الوارد: 1" })).toBeVisible();
  await expect(numbers.getByRole("link", { name: "مخزون منخفض: 0" })).toBeVisible();
  await expect(numbers.getByRole("listitem").filter({ hasText: "يلعبون الآن" })).toHaveText(/1$/);

  const feed = (await pane(page, "آخر النشاط")).getByRole("listitem");
  await expect(feed).toHaveCount(10);
  await expect(feed.first()).toContainText(`@falcon_${tag}`);
  await expect(feed.first()).toContainText("رمز QR");
  await expect(feed.filter({ hasText: "@riyadh.test" })).toHaveCount(0);

  const quests = await pane(page, "المهام");
  const lion = quests.getByRole("listitem").filter({ hasText: "الأسد 3" });
  // The mark before the percentage keeps its sign at the number.
  await expect(lion).toContainText("المنجزون: 1 (\u200e100%)");
  await (
    await openMore(page, "الأسد 3")
  )
    .getByRole("menuitem", { name: "تثبيت في «التالي»" })
    .click();
  await expect(lion.getByText("مثبّت في «التالي»")).toBeVisible();

  // Pause (T-603b): the confirmation says what happens; Cancel changes nothing, the action pauses.
  await (await openMore(page, "الأسد 3")).getByRole("menuitem", { name: "إيقاف مؤقت" }).click();
  const pausing = page.getByRole("alertdialog", { name: "إيقاف «الأسد 3» مؤقتًا؟" });
  await expect(pausing).toContainText("ولا تُسحب أي نقاط");
  await pausing.getByRole("button", { name: "إلغاء" }).click();
  await expect(pausing).toHaveCount(0);
  // The closed menu of the row holds the same words, so only what is in sight counts.
  const paused = lion.getByText("إيقاف مؤقت").filter({ visible: true });
  await expect(paused).toHaveCount(0);
  await (await openMore(page, "الأسد 3")).getByRole("menuitem", { name: "إيقاف مؤقت" }).click();
  await pausing.getByRole("button", { name: "إيقاف مؤقت" }).click();
  await expect(said("أُوقف الإنجاز مؤقتًا")).toBeVisible();
  await expect(paused).toBeVisible();
  await expect(
    (await openMore(page, "الأسد 3")).getByRole("menuitem", { name: "استئناف" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // Double points start in a drawer over the room; from then on they stand with what runs right now.
  const running = page.getByRole("region", { name: "جارٍ الآن" });
  await expect(running).toHaveCount(0);
  await page.getByRole("main").getByRole("button", { name: "النقاط المضاعفة" }).click();
  const double = page.getByRole("dialog", { name: "النقاط المضاعفة" });
  await double.getByRole("button", { name: "بدء مضاعفة" }).click();
  await expect(said("حُفظت المضاعفة.")).toBeVisible();
  await expect(double).toHaveCount(0);
  const boost = running.getByRole("listitem").filter({ hasText: "النقاط المضاعفة" });
  await expect(boost).toContainText(/حتى .*\d{2}:\d{2}/);
  await expect(boost).toContainText("بعد ");

  // An emulated phone pans its visual viewport when a field takes focus and keeps the pan, which shifts later clicks; so
  // each part that types starts on a fresh page.
  await page.goto(room);
  await page.getByRole("main").getByRole("button", { name: "إرسال إعلان" }).click();
  const announcing = page.getByRole("dialog", { name: "إعلان جديد" });
  await announcing.getByLabel("العنوان بالعربية").fill("افتتاح القاعة");
  await announcing.getByLabel("العنوان بالإنجليزية").fill("Hall open");
  await announcing.getByLabel("النص بالعربية").fill("القاعة مفتوحة الآن");
  await announcing.getByLabel("النص بالإنجليزية").fill("The hall is open now");
  await announcing.getByRole("button", { name: "إرسال الإعلان" }).click();
  const confirm = page.getByRole("alertdialog", { name: "إرسال الإعلان؟" });
  await expect(confirm).toContainText("سيصل الآن إلى 1 ممن انضموا إلى الفعالية.");
  await confirm.getByRole("button", { name: "إلغاء" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(announcing.getByLabel("العنوان بالعربية")).toHaveValue("افتتاح القاعة");

  await page.goto(room);
  const flash = (await pane(page, "المهام"))
    .getByRole("listitem")
    .filter({ hasText: "الصقر الذهبي" });
  await expect(flash).toContainText("بوقت محدود · بانتظار الإطلاق");
  await flash.getByRole("button", { name: "إطلاق الآن: الصقر الذهبي" }).click();
  const launch = page.getByRole("alertdialog");
  await launch.getByLabel("المدة بالدقائق (1 إلى 1,440)").fill("20");
  await launch.getByRole("button", { name: "إطلاق الآن" }).click();
  await expect(flash).toContainText("بوقت محدود · حتى");
  await expect(flash.getByRole("button", { name: "إنهاء الآن: الصقر الذهبي" })).toBeVisible();

  // What ends next stands first, and its button ends it right there.
  await expect(running.getByRole("listitem")).toHaveCount(2);
  await expect(running.getByRole("listitem").first()).toContainText("الصقر الذهبي");
  await boost.getByRole("button", { name: /^إيقاف: / }).click();
  await page
    .getByRole("alertdialog", { name: "إيقاف النقاط المضاعفة؟" })
    .getByRole("button", { name: "إيقاف" })
    .click();
  await expect(running.getByRole("listitem")).toHaveCount(1);

  await page.goto(room.replace("/ar/", "/en/"));
  await expect(page.getByRole("heading", { name: "Control room", level: 1 })).toBeVisible();
  await expect(page.getByRole("list", { name: "Live numbers" })).toBeVisible();
  await expect((await pane(page, "Latest activity")).getByRole("listitem")).toHaveCount(10);
});

test("opens with the event, and offers no double points or flash launch while their switches are off", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const event = eventOf(page);
  const base = page.url().replace(/\/quests$/, "");
  await makeQuest(page, event, { ar: "الصقر الذهبي" }, { flash: true });

  await page.goto(`${base}/control`);
  await expect(page.getByText("تُفتح عند بدء الفعالية")).toBeVisible();
  await expect(page.getByRole("list", { name: "أرقام مباشرة" })).toHaveCount(0);

  await page.goto(`${base}/features`);
  for (const label of ["تشغيل مهام بوقت محدود في الفعالية", "تشغيل النقاط المضاعفة في الفعالية"]) {
    const toggle = page.getByLabel(label);
    await toggle.uncheck();
    // The box is disabled while the change is being saved.
    await expect(toggle).toBeEnabled();
    await expect(toggle).not.toBeChecked();
  }
  await goLive(request, event.eventId);
  await page.goto(`${base}/control`);
  const flash = (await pane(page, "المهام"))
    .getByRole("listitem")
    .filter({ hasText: "الصقر الذهبي" });
  await expect(flash).toBeVisible();
  await expect(flash.getByRole("button", { name: /^إطلاق الآن/ })).toHaveCount(0);
  const main = page.getByRole("main");
  await expect(main.getByRole("button", { name: "منح النقاط" })).toBeVisible();
  await expect(main.getByRole("button", { name: /^النقاط المضاعفة/ })).toHaveCount(0);
});
