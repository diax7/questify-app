import { expect, test, type Locator, type Page } from "@playwright/test";
import { asksAs } from "#e2e/asks.ts";
import { openBuilder } from "#e2e/builder.ts";
import { eventOf } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/*
 * An event run by keyboard alone, in Arabic: a quest is added, a request answered, points given and the results
 * confirmed. Every stop on the way can be seen, no way is longer than a page's own menu, and no press loses the focus.
 */

/** More stops than any of these pages has before what a person came for. */
const MOST = 60;

/** What nobody could see of the element that has the focus: nothing where all is well, or where the page's end is passed. */
const unseen = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const at = document.activeElement;
    if (at === null || at === document.body) {
      return "";
    }
    const { top, bottom, left, right } = at.getBoundingClientRect();
    const inSight = bottom > 0 && top < innerHeight && right > 0 && left < innerWidth;
    // A row draws the frame on the layer that makes all of it one link, a box on what is around its field.
    const ringed = [
      getComputedStyle(at),
      getComputedStyle(at, "::after"),
      ...[at.parentElement, at.parentElement?.parentElement].flatMap((around) =>
        around ? [getComputedStyle(around)] : [],
      ),
    ].some(({ outlineStyle, outlineWidth }) => outlineStyle !== "none" && outlineWidth !== "0px");
    return inSight && ringed ? "" : at.outerHTML.slice(0, 160);
  });

/** Presses Tab, or Shift and Tab, until `target` has the focus. */
async function walkTo(page: Page, target: Locator, key: "Tab" | "Shift+Tab" = "Tab") {
  await expect(target).toBeVisible();
  for (let stop = 1; stop <= MOST; stop += 1) {
    await page.keyboard.press(key);
    // A drawer that slides in brings its first buttons along.
    await expect
      .poll(() => unseen(page), { message: `stop ${stop} on the way to ${String(target)}` })
      .toBe("");
    if (await target.evaluate((element) => element === document.activeElement)) {
      return;
    }
  }
  throw new Error(`${String(target)} is not reached with ${MOST} presses`);
}

/** Goes there and presses it. */
async function press(page: Page, target: Locator, key?: "Tab" | "Shift+Tab") {
  await walkTo(page, target, key);
  await page.keyboard.press("Enter");
}

/** Goes to a field and writes into it. */
async function write(page: Page, field: Locator, text: string) {
  await walkTo(page, field);
  await page.keyboard.type(text);
  await expect(field).toHaveValue(text);
}

/** The focus is in the live phone. */
const inPhone = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.activeElement?.tagName === "IFRAME");

/** Presses Tab until the live phone lets the focus go: past everything on the app's own page, so more often than elsewhere. */
async function leavePhone(page: Page) {
  for (let stop = 1; stop <= 2 * MOST && (await inPhone(page)); stop += 1) {
    await page.keyboard.press("Tab");
  }
  expect(await inPhone(page)).toBe(false);
}

/** The focus stands on something inside `place`. */
const expectFocusIn = (place: Locator) =>
  expect
    .poll(() =>
      place.evaluate((element) => {
        const at = document.activeElement;
        return at !== document.body && element.contains(at);
      }),
    )
    .toBe(true);

test.beforeEach(({ page: _page }, info) => {
  test.skip(info.project.name === "phone", "a phone has no Tab key");
  test.setTimeout(120_000);
});

test("by keyboard alone: an event is opened, and a quest is added to it past the live phone", async ({
  page,
}, info) => {
  await openBuilder(page, info.project.name);
  await page.goto(page.url().replace(/\/[0-9a-f-]{36}\/quests$/, ""));
  const main = page.getByRole("main");
  await press(page, main.getByRole("link", { name: "ملتقى نجد", exact: true }));
  await expect(page.getByRole("heading", { name: "ملتقى نجد", level: 1 })).toBeFocused();

  const menu = page.getByRole("navigation").getByRole("link", { name: "المهام", exact: true });
  await press(page, menu, "Shift+Tab");
  await expect(page.getByRole("heading", { name: "المهام", level: 1 })).toBeFocused();

  await press(page, main.getByRole("button", { name: "إضافة مهمة", exact: true }).first());
  const form = page.getByRole("dialog", { name: "إضافة مهمة", exact: true });
  await expectFocusIn(form);
  await press(page, form.getByRole("button", { name: "إدخال رمز", exact: true }));
  const title = form.getByRole("textbox", { name: "العنوان بالعربية" });
  await expect(title).toBeFocused();
  await page.keyboard.type("كلمة السر");
  await write(page, form.getByRole("textbox", { name: "الرمز", exact: true }), "FANOUS26");
  // With the app in it, the phone has some thirty stops of its own; one button leads into it instead, and Tab out again.
  await press(page, form.getByRole("button", { name: "استخدم التطبيق" }));
  await expect.poll(() => inPhone(page)).toBe(true);
  await page.keyboard.press("Escape");
  await leavePhone(page);
  await expectFocusIn(form);
  await press(page, form.getByRole("button", { name: "إضافة مهمة", exact: true }));
  await expect(form).toHaveCount(0);
  await expect(main.getByRole("link", { name: "كلمة السر", exact: true })).toBeVisible();
  await expectFocusIn(main);
});

test("by keyboard alone: a request is answered, points are given and the results confirmed", async ({
  page,
  request,
}, info) => {
  await openBuilder(page, info.project.name);
  const { eventId } = eventOf(page);
  const eventUrl = page.url().replace(/\/quests$/, "");
  const tag = `${Date.now() % 1_000_000}`;
  const control = async (path: string, data: object) => {
    const done = await request.post(`http://127.0.0.1:${CONTROL_PORT}${path}`, {
      data: { eventId, ...data },
    });
    expect(done.status(), await done.text()).toBe(204);
  };
  await control("/event-status", { status: "live" });
  await control("/scored", { usernames: [`hawk_${tag}`, `owl_${tag}`], points: [300, 100] });
  await asksAs(request, eventId, `ask_${tag}`, [
    { kind: "question", text: "أين المسرح؟" },
    { kind: "prize", text: "الجائزة لم تصل" },
  ]);
  const main = page.getByRole("main");
  const said = (text: string) => page.getByRole("status").filter({ hasText: text });

  await page.goto(eventUrl);
  const waiting = main.getByRole("region", { name: "بانتظارك" });
  const answer = waiting.getByRole("button", { name: `رد: @ask_${tag}` });
  await expect(answer).toHaveCount(2);
  await press(page, answer.first());
  const ask = page.getByRole("dialog", { name: `@ask_${tag}` });
  await expectFocusIn(ask);
  await write(page, ask.getByRole("textbox", { name: "الرد" }), "جائزتك جاهزة عند المكتب");
  await press(page, ask.getByRole("button", { name: "إرسال الرد" }));
  await expect(said("أُرسل الرد")).toBeVisible();
  await expect(answer).toHaveCount(1);
  await expect(answer).toBeFocused();

  await page.goto(`${eventUrl}/players`);
  const hawk = main.getByRole("link", { name: `@hawk_${tag}` });
  await press(page, hawk);
  const player = page.getByRole("dialog", { name: `@hawk_${tag}`, exact: true });
  await expectFocusIn(player);
  await press(page, player.getByRole("button", { name: "منح النقاط" }));
  const form = page.getByRole("dialog", { name: /^منح .* نقاطًا$/ });
  await expectFocusIn(form);
  const points = form.getByLabel("عدد النقاط");
  if (!(await points.evaluate((element) => element === document.activeElement))) {
    await walkTo(page, points);
  }
  await page.keyboard.type("50");
  await write(page, form.getByRole("textbox", { name: "السبب" }), "ساعد في تنظيم الطابور");
  await press(page, form.getByRole("button", { name: "منح النقاط" }));
  const sure = page.getByRole("alertdialog", { name: "تأكيد المنح" });
  await expectFocusIn(sure);
  await press(page, sure.getByRole("button", { name: "منح النقاط" }));
  await expect(form).toHaveCount(0);
  await expectFocusIn(player);
  await page.keyboard.press("Escape");
  await expect(player).toHaveCount(0);
  await expect(hawk).toBeFocused();

  await control("/event-status", { status: "ended" });
  await page.goto(`${eventUrl}/prizes`);
  await press(page, main.getByRole("button", { name: "تأكيد النتائج" }));
  const confirm = page.getByRole("alertdialog");
  await expectFocusIn(confirm);
  await press(page, confirm.getByRole("button", { name: "تأكيد النتائج" }));
  await expect(page.locator("[aria-current=step]")).toContainText("الإعلان");
  await expectFocusIn(main);
});
