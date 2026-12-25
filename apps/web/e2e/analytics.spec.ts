import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import {
  expectCleanLayout,
  expectStateContrast,
  waitUntilSettled,
  watchRequests,
} from "#e2e/layout.ts";
import { openFromMenu, openTab } from "#e2e/nav.ts";
import { makeEvent } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

/**
 * The analytics page (T-607), in Arabic: the way to invite people for an event nobody joined, then ten players who
 * joined by every source, the event's four totals with the way to what waits, the quests most and fewest completed with
 * "View more", a route with the step after which most stopped, the points and what was collected of each reward, the chart
 * read by keyboard; the spreadsheets behind one button, a sponsor's own totals, the report on one sheet of paper; and the
 * English headings.
 */
/** The filled page read as the layout check reads every page: no overflow, overlap, small text or nested box. */
async function checkLayout(
  page: Page,
  project: string,
  where: string,
  paper?: string,
): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, 0));
  await waitUntilSettled(page, where);
  await expectCleanLayout(page, where, paper);
  if (project === "desktop") {
    await expectStateContrast(page, where, "body");
  }
}
/** The report's sheets, as they are printed. */
const SHEET = "main article";
const BOM = String.fromCharCode(0xfeff);
/** Nobody sees it: in an Arabic line it keeps a percent sign at its number. */
const LTR = "\u200e";
const LINE_BREAK = String.fromCharCode(13, 10);

/** Saves one of the event's files from the menu behind "Export", or with a sponsor chosen the one the button saves. */
async function savedFile(page: Page, name?: string): Promise<string> {
  const button = page.getByRole("button", { name: "التصدير", exact: true });
  if (name !== undefined) {
    await button.click();
  }
  const saves = name === undefined ? button : page.getByRole("menuitem", { name, exact: true });
  const [download] = await Promise.all([page.waitForEvent("download"), saves.click()]);
  return readFileSync(await download.path(), "utf8");
}
/** Each player's first time of a quest, over the eight quests of the event; four of them did one a second time. */
const FINISHED = 8 + 6 + 2 + 1 + 5 + 3 + 1;
const tile = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
/** One number of a strip: the strip is a list under its name. */
const numberIn = (page: Page, strip: string, name: string) =>
  page
    .getByRole("list", { name: strip, exact: true })
    .getByRole("listitem")
    .filter({ hasText: name });

/**
 * The cards that sit in one row are as tall as each other (ADR-392 (6)). Returns how many rows held more than one of
 * the named cards, so a page too narrow to put two side by side is not mistaken for a pass.
 */
async function expectRowsEqualHeight(page: Page, names: readonly string[]): Promise<number> {
  const boxes = await Promise.all(names.map((name) => tile(page, name).boundingBox()));
  const rows = new Map<number, number[]>();
  for (const [index, box] of boxes.entries()) {
    expect(box, `${names[index]} is on the page`).not.toBeNull();
    const top = Math.round(box?.y ?? 0);
    const row = [...rows.keys()].find((key) => Math.abs(key - top) <= 1) ?? top;
    rows.set(row, [...(rows.get(row) ?? []), box?.height ?? 0]);
  }
  for (const [top, heights] of rows) {
    for (const height of heights) {
      expect(height, `the cards of the row at ${top}px have one height`).toBeCloseTo(
        heights[0] ?? 0,
        0,
      );
    }
  }
  return [...rows.values()].filter((heights) => heights.length > 1).length;
}

test("shows the event's analytics from nothing to a played event", async ({
  page,
  request,
}, info) => {
  test.setTimeout(150_000);
  await openBuilder(page, info.project.name);
  // The quest page reads its quests and items after it draws; leaving before they arrive leaves requests the settle check would wait for.
  await page.waitForLoadState("networkidle");
  watchRequests(page);
  const empty = page.url().replace(/\/quests$/, "");
  await page.goto(empty);
  await openFromMenu(page, "التحليلات");
  await expect(page.getByRole("heading", { name: "التحليلات", level: 1 })).toBeVisible();
  // Nobody has joined: no row of zeros, but the page that brings people in.
  await expect(page.getByText("لا أرقام بعد", { exact: true })).toBeVisible();
  await expect(tile(page, "إجمالي الفعالية")).toHaveCount(0);
  await expect(
    page.getByRole("main").getByRole("link", { name: "الدعوة والانضمام", exact: true }),
  ).toHaveAttribute("href", /\/joining$/);

  // The figures of an event are kept for 30 seconds, so another event that nobody has looked at yet is the played one.
  const { organizerId, eventId } = await makeEvent(page, { ar: "ملتقى نجد", en: "Najd Meetup" });
  const event = `/ar/organizers/${organizerId}/events/${eventId}`;
  const seeded = await request.post(`http://127.0.0.1:${CONTROL_PORT}/analytics-seed`, {
    data: { eventId },
  });
  expect(seeded.status()).toBe(204);
  await page.goto(`${event}/analytics`);
  const totals = "إجمالي الفعالية";
  await expect(numberIn(page, totals, "انضموا")).toContainText("10");
  await expect(numberIn(page, totals, "شاركوا")).toContainText(/8\s*80%/);
  await expect(numberIn(page, totals, "الجوائز المُسلّمة")).toContainText("1");
  // Both that wait were ordered in the shop, so their number leads straight to it.
  await expect(page.getByRole("link", { name: "بانتظار الاستلام: 2", exact: true })).toHaveAttribute(
    "href",
    /\/rewards$/,
  );

  // The ways people came in; one that nobody used stands only with all of them.
  const sources = page.getByRole("region", { name: "طريقة الانضمام", exact: true });
  await expect(sources.getByRole("listitem")).toHaveCount(5);
  await expect(sources.getByRole("listitem").filter({ hasText: "رمز الانضمام" })).toContainText(
    `2 (${LTR}20%)`,
  );
  await page.getByRole("button", { name: "عرض المزيد: طريقة الانضمام" }).click();
  const everyWay = page.getByRole("dialog", { name: "طريقة الانضمام" });
  await expect(everyWay.getByRole("listitem")).toHaveCount(6);
  await expect(everyWay.getByRole("listitem").filter({ hasText: "أخرى" })).toContainText(
    `0 (${LTR}0%)`,
  );
  await everyWay.getByRole("button", { name: "إغلاق" }).click();

  // The line in words for a screen reader, always on the page; a tap opens the readout and a lifted finger leaves it.
  const line = page.getByRole("group", { name: "انضموا", exact: true });
  await expect(line).toHaveAccessibleDescription(/^.+: \d+ · .+: \d+$/);
  await expect(line.getByRole("status")).toHaveCount(0);
  const plot = await line.boundingBox();
  const touch = {
    pointerType: "touch",
    clientX: (plot?.x ?? 0) + 2,
    clientY: (plot?.y ?? 0) + (plot?.height ?? 0) / 2,
  };
  await line.dispatchEvent("pointerdown", touch);
  await expect(line.getByRole("status")).toHaveText(/: \d+$/);
  await line.dispatchEvent("pointerout", touch);
  await expect(line.getByRole("status")).toHaveCount(1);
  await line.dispatchEvent("pointerout", { ...touch, pointerType: "mouse" });
  await expect(line.getByRole("status")).toHaveCount(0);

  // The line, read with the keyboard: the last hour first, then the first.
  await line.focus();
  await expect(line.getByRole("status")).toHaveText(/: \d+$/);
  const latest = await line.getByRole("status").textContent();
  await line.press("Home");
  await expect(line.getByRole("status")).not.toHaveText(latest ?? "");

  const most = page.getByRole("region", { name: "الأكثر إنجازًا", exact: true });
  await expect(most.getByRole("listitem")).toHaveCount(5);
  await expect(most.getByRole("listitem").first()).toContainText("الخطوة 1");
  await expect(most.getByRole("listitem").first()).toContainText(`8 (${LTR}80%)`);
  const least = page.getByRole("region", { name: "الأقل إنجازًا", exact: true });
  await expect(least.getByRole("listitem").first()).toContainText("مهمة حرة 4");
  await expect(least.getByRole("listitem").first()).toContainText(`0 (${LTR}0%)`);
  await page.getByRole("button", { name: "عرض المزيد: الأكثر إنجازًا" }).click();
  const all = page.getByRole("dialog", { name: "الأكثر إنجازًا" });
  await expect(all.getByRole("listitem")).toHaveCount(8);
  await all.getByRole("button", { name: "إغلاق" }).click();

  // The category in order, step by step, and once the words where most stopped: after the second step, 4 of its 6. The
  // category without an order has no next step, so nobody stops in it and there is nothing to choose.
  const stops = page.getByRole("region", { name: "أين يتوقف لاعبون", exact: true });
  await expect(stops).toContainText("الدرب");
  await expect(stops.getByRole("combobox")).toHaveCount(0);
  const steps = stops.getByRole("listitem");
  await expect(steps).toHaveCount(4);
  await expect(steps.nth(1)).toContainText("الخطوة 2");
  await expect(steps.nth(1)).toContainText("توقف 4 من 6");
  await expect(stops.getByText(/^توقف/)).toHaveCount(1);

  await expect(numberIn(page, "نقاط", "المكتسب (نقاط)")).toContainText("500");
  await expect(numberIn(page, "نقاط", "المصروف (نقاط)")).toContainText("70");
  const rewards = page.getByRole("region", { name: "الاستبدال لكل جائزة", exact: true });
  await expect(rewards.getByRole("listitem")).toHaveCount(2);
  await expect(rewards.getByRole("listitem").first()).toContainText("هودي الفعالية");
  await expect(rewards.getByRole("listitem").first()).toContainText("المُسلّم: 1");
  await expect(rewards.getByRole("listitem").first()).toContainText("المحجوز: 1 · المتبقي: 3");

  const rows = await expectRowsEqualHeight(page, [
    "طريقة الانضمام",
    "الأكثر إنجازًا",
    "الأقل إنجازًا",
    "أين يتوقف لاعبون",
    "الاستبدال لكل جائزة",
  ]);
  if (info.project.name === "desktop") {
    expect(rows).toBeGreaterThanOrEqual(1);
  }

  // No time-spent figure and no heatmap anywhere (FR-1203).
  await expect(page.getByText(/خريطة حرارية|time spent|heatmap/i)).toHaveCount(0);
  await checkLayout(page, info.project.name, "ar analytics");

  // The spreadsheets (T-608): the players file holds a username, the status, when they joined and their points, and no
  // contact detail; a sponsor's file holds totals and no player.
  const players = await savedFile(page, "اللاعبون");
  expect(players.startsWith(BOM)).toBe(true);
  const playerLines = players.slice(1).trimEnd().split(LINE_BREAK);
  expect(playerLines[0]).toBe("اسم المستخدم,الحالة,وقت الانضمام,النقاط");
  expect(playerLines).toHaveLength(11);
  expect(players).not.toMatch(/@|\+966/);
  const completions = await savedFile(page, "الإنجازات");
  expect(completions.trimEnd().split(LINE_BREAK)).toHaveLength(1 + FINISHED + 4);

  // The sponsor filter: totals instead of the event's figures, a count of one to four players in words, and the
  // sponsor's file in place of the player files.
  const filter = page.getByLabel("الراعي", { exact: true });
  await filter.selectOption({ label: "أكمي" });
  await expect(page.getByRole("heading", { name: "إجماليات أكمي" })).toBeVisible();
  await expect(tile(page, "الزيارات")).toContainText("8");
  await expect(tile(page, "الإنجازات")).toContainText("8");
  await expect(tile(page, "الاستبدالات")).toContainText("0");
  const sponsorFile = await savedFile(page);
  expect(sponsorFile.slice(1).trimEnd().split(LINE_BREAK)).toEqual([
    "المجموعة,العنصر,المقياس,العدد",
    "الإجماليات,أكمي,الزيارات,8",
    "الإجماليات,,الإنجازات,8",
    "الإجماليات,,الاستبدالات,0",
    "المهمة,الخطوة 1,اللاعبون,8",
  ]);
  await filter.selectOption({ label: "الهادئة" });
  await expect(tile(page, "الزيارات")).toContainText("أقل من 5");
  await expect(tile(page, "الاستبدالات")).toContainText("أقل من 5");
  await expect(page.getByText("الخطوة 4")).toBeVisible();
  await expect(page.getByText("لاعبون: 1")).toHaveCount(0);
  await checkLayout(page, info.project.name, "ar analytics sponsor");
  await filter.selectOption({ label: "كل الرعاة" });

  // The report on paper: one sheet of A4 that stands on its own, with Arabic type and Western digits.
  await openTab(page, "التقرير");
  await expect(page.getByRole("heading", { name: "تقرير الفعالية", level: 1 })).toBeVisible();
  const sheet = page.getByRole("article");
  await expect(sheet).toHaveCount(1);
  await expect(sheet.getByRole("heading", { level: 2 })).toBeVisible();
  // People, not points: who took part stands with their share of everybody who joined.
  await expect(sheet.getByRole("term")).toHaveText([
    "ما أُنجز من مهام",
    "انضموا",
    "شاركوا",
    "الجوائز المُسلّمة",
  ]);
  await expect(sheet.getByRole("definition").nth(0)).toHaveText(String(FINISHED));
  await expect(sheet.getByRole("definition").nth(1)).toHaveText("10");
  await expect(sheet.getByRole("definition").nth(2)).toHaveText(/^8 ?80%$/);
  await expect(sheet.getByRole("definition").nth(3)).toHaveText("أقل من 5");
  await expect(sheet).toContainText("الخطوة 1");
  // Under a sponsor what it is linked to, and what came of it in the paper's own words for a small number.
  const thanked = sheet.getByRole("listitem");
  await expect(thanked.filter({ hasText: "الإنجازات: 8" })).toContainText("الخطوة 1");
  await expect(thanked.filter({ hasText: "الإنجازات: أقل من 5" })).toHaveCount(1);
  await expect(sheet).not.toContainText(/@|an\d+_/);
  await checkLayout(page, info.project.name, "ar report", SHEET);
  // The button records the print (204) and only then opens the print dialog.
  await page.evaluate(() => {
    const counted = window as unknown as { printed: number };
    counted.printed = 0;
    window.print = () => {
      counted.printed += 1;
    };
  });
  const recorded = page.waitForResponse(
    (response) => response.url().endsWith("/report") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "طباعة أو حفظ PDF" }).click();
  expect((await recorded).status()).toBe(204);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed))
    .toBe(1);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("heading", { name: "تقرير الفعالية", level: 1 })).toBeHidden();
  await expect(sheet).toBeVisible();
  const pages = async () =>
    (await page.pdf({ preferCSSPageSize: true })).toString("latin1").match(/\/Type\s*\/Page[^s]/g)
      ?.length;
  expect(await pages()).toBe(1);
  await page.emulateMedia({ media: "screen" });

  // The tables behind it are a second sheet, only when they are asked for.
  await page.getByRole("checkbox", { name: "مع الجداول" }).check();
  await expect(sheet).toHaveCount(2);
  await checkLayout(page, info.project.name, "ar report with tables", SHEET);
  await page.emulateMedia({ media: "print" });
  expect(await pages()).toBe(2);
  await page.emulateMedia({ media: "screen" });

  await page.goto(
    page
      .url()
      .replace("/ar/", "/en/")
      .replace(/\/analytics\/report$/, "/analytics"),
  );
  await expect(page.getByRole("heading", { name: "Analytics", level: 1 })).toBeVisible();
  await expect(numberIn(page, "Event totals", "Joined")).toContainText("10");
  await expect(numberIn(page, "Event totals", "Took part")).toContainText("80%");
  await expect(numberIn(page, "Points", "Points earned")).toContainText("500");
  await expect(page.getByRole("region", { name: "Redemptions per reward" })).toContainText(
    "1 collected",
  );
  await checkLayout(page, info.project.name, "en analytics");

  // Once the event is over, its own page and the report say one number of finished quests.
  const over = await request.post(`http://127.0.0.1:${CONTROL_PORT}/event-status`, {
    data: { eventId, status: "ended" },
  });
  expect(over.status()).toBe(204);
  await page.goto(event.replace("/ar/", "/en/"));
  await expect(numberIn(page, "Headline numbers", "Quests done")).toContainText(String(FINISHED));
  await page.goto(`${event.replace("/ar/", "/en/")}/analytics/report`);
  await expect(sheet.getByRole("definition").nth(0)).toHaveText(String(FINISHED));
});
