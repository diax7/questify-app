import { expect, test } from "@playwright/test";
import { asksAs } from "#e2e/asks.ts";
import { openBuilder } from "#e2e/builder.ts";
import { expectControlsApart } from "#e2e/layout.ts";
import { openMore } from "#e2e/nav.ts";
import { eventOf } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * The event's own page on the evening and after it (FR-1825, FR-1028), in Arabic: its numbers, the first requests of the
 * Inbox with the Inbox's own number, high enough on a phone to be on the first screen, one of them answered without leaving
 * the page, and Announce in the head. Then the owner ends the event from the page's menu, and the same address says who won
 * and what is left to close, the Inbox among it. The same two pages in English.
 */
test("the event's page answers a request while it runs, and says who won and what is left after its end", async ({
  page,
  request,
}, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  const { eventId } = eventOf(page);
  const eventUrl = page.url().replace(/\/quests$/, "");
  const inEnglish = eventUrl.replace("/ar/", "/en/");
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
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

  await page.goto(eventUrl);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "ملتقى نجد", level: 1 })).toBeVisible();
  const numbers = main.getByRole("list", { name: "أرقام مباشرة" });
  await expect(numbers.getByRole("link", { name: /^اللاعبون: 3( |$)/ })).toBeVisible();
  await expect(numbers.getByRole("link", { name: "مخزون منخفض: 0" })).toHaveAttribute(
    "href",
    /\/rewards\?show=low$/,
  );
  await expect(main.getByRole("link", { name: "إرسال إعلان" })).toHaveAttribute(
    "href",
    /\/announcements\?new=1$/,
  );

  // Somebody waits at the prize desk, so the prize comes before the question that was asked first.
  const waiting = main.getByRole("region", { name: "بانتظارك" });
  const rows = waiting.getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("الجائزة لم تصل");
  await expect(rows.nth(1)).toContainText("أين المسرح؟");
  await expect(waiting.getByRole("link", { name: "الوارد 2", exact: true })).toHaveAttribute(
    "href",
    /\/inbox$/,
  );
  if (info.project.name === "phone") {
    // Under the name, which has its line for itself, and the button: still in the upper half of the window.
    expect((await rows.nth(0).boundingBox())?.y).toBeLessThan(780 / 2);
  }
  await expectControlsApart(page, "ar event while it runs");

  const reply = { name: `رد: @ask_${tag}` };
  await rows.nth(0).getByRole("button", reply).click();
  const drawer = page.getByRole("dialog", { name: `@ask_${tag}` });
  await expect(drawer).toContainText("الجائزة لم تصل");
  await drawer.getByRole("textbox", { name: "الرد" }).fill("جائزتك جاهزة عند المكتب");
  await drawer.getByRole("button", { name: "إرسال الرد" }).click();
  await expect(page.getByRole("status").filter({ hasText: "أُرسل الرد" })).toBeVisible();
  await expect(drawer).toHaveCount(0);
  await expect(page).toHaveURL(eventUrl);
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0).getByRole("button", reply)).toBeFocused();
  await expect(waiting.getByRole("link", { name: "الوارد 1", exact: true })).toBeVisible();

  await page.goto(inEnglish);
  await expect(main.getByRole("region", { name: "Needs you" }).getByRole("listitem")).toHaveCount(
    1,
  );
  await expect(main.getByRole("link", { name: "Inbox 1", exact: true })).toBeVisible();

  await page.goto(eventUrl);
  await expect(rows).toHaveCount(1);
  await (
    await openMore(page, "ملتقى نجد")
  )
    .getByRole("menuitem", { name: "إنهاء الفعالية الآن" })
    .click();
  await page
    .getByRole("alertdialog", { name: "إنهاء الفعالية الآن؟" })
    .getByRole("button", { name: "إنهاء الفعالية الآن" })
    .click();

  const last = main.getByRole("region", { name: "الخطوات الأخيرة" });
  await expect(last.getByRole("listitem")).toHaveText([
    /^تأكيد النتائج/,
    /^إعلان الفائزين/,
    /^جوائز لم تُستلم: 0/,
    /^الوارد 1/,
  ]);
  await expect(waiting).toHaveCount(0);
  await expect(main.getByRole("region", { name: "النتائج" })).toContainText(`@hawk_${tag}`);
  // The page's button comes first: what the owner does next.
  await expect(
    main.getByRole("link", { name: "تأكيد النتائج", exact: true }).first(),
  ).toHaveAttribute("href", /\/prizes$/);
  await expectControlsApart(page, "ar event after its end");

  await page.goto(inEnglish);
  await expect(main.getByRole("region", { name: "Results" })).toContainText(`@hawk_${tag}`);
  await expectControlsApart(page, "en event after its end");
  await main
    .getByRole("region", { name: "Last steps" })
    .getByRole("link", { name: "Open: Inbox 1" })
    .click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(main.getByRole("heading", { name: "Help 1", level: 2 })).toBeVisible();
});
