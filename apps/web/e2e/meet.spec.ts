import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import {
  MORE_OPTIONS,
  addQuest,
  newQuest,
  openFold,
  openForm,
  pressAdd,
  questRow,
} from "#e2e/quest-form.ts";

/**
 * Meet-someone in the dashboard (T-303c), in Arabic, right to left, on the desktop and the phone screen: a meet quest
 * with its daily cap (refused above the cap for the whole event), and the event's meet-someone switch.
 */

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("builds a meet quest with its daily cap, refusing one above the cap for the whole event", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  const form = await newQuest(page, "meet", "تعرّف على لاعب");
  await expect(form.getByText(/يتجدد كل دقيقة، فلا تنفع لقطات الشاشة/)).toBeAttached();
  await openFold(form, MORE_OPTIONS);
  await expect(form.getByRole("checkbox", { name: "الظهور في التطبيق" })).toBeVisible();
  await expect(form.getByRole("group", { name: "طريقة التحقق" })).toHaveCount(0);
  const dailyCap = form.getByRole("textbox", { name: "أقصى عدد في اليوم" });
  await expect(dailyCap).toHaveValue("5");
  const eventCap = form.getByRole("textbox", { name: "أقصى عدد في الفعالية" });
  await expect(eventCap).toHaveValue("10");

  await dailyCap.fill("12");
  await pressAdd(form);
  await expect(form.getByText("لا يقل عن الحد اليومي.")).toBeVisible();
  // The box that is refused takes the focus; what is typed before that would land in it.
  await expect(eventCap).toBeFocused();

  await dailyCap.fill("3");
  await addQuest(form);
  await expect(questRow(page, "تعرّف على لاعب")).toBeVisible();
  const saved = await openForm(page, "تعرّف على لاعب");
  await expect(saved.getByRole("textbox", { name: "أقصى عدد في اليوم" })).toHaveValue("3");
  await expectNoSidewaysScroll(page);
});

test("the owner switches meet-someone quests off and on for the event", async ({ page }, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await page.goto(page.url().replace(/\/quests$/, "/features"));

  const box = page.getByLabel("إظهار مهام التعارف في التطبيق");
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(box).not.toBeChecked();
  await expect(box).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(box).toBeChecked();
  await expectNoSidewaysScroll(page);
});
