import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";
import {
  KINDS,
  PLACE_TIME,
  addQuest,
  newQuest,
  openFold,
  openForm,
  openKinds,
  pressAdd,
  questRow,
  save,
} from "#e2e/quest-form.ts";

/**
 * Location in the dashboard (T-303b): the event's venue pin and radius, a scan quest's place, and the two location
 * cases on the Flags page. All in Arabic, right to left, on the desktop and the phone screen.
 */

const LAT = "خط العرض";
const LNG = "خط الطول";
const PLACE_RADIUS = "نصف القطر بالأمتار";
const PLACE_PIN = "الموقع على الخريطة";
const VENUE_PIN = "موقع مكان الفعالية";
const SAVE_EVENT = { name: "حفظ", exact: true };

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("an owner saves the event's venue pin and radius, sees them again, and clears the pin", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  await page.goto(page.url().replace(/\/quests$/, "/details"));
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  // Few events need it, so it is one line until somebody opens it.
  const pin = page.getByRole("region", { name: VENUE_PIN, exact: true });
  const add = pin.getByRole("button", { name: `إضافة: ${VENUE_PIN}` });
  const lat = pin.getByLabel(LAT, { exact: true });
  const lng = pin.getByLabel(LNG, { exact: true });
  const radius = pin.getByLabel("نطاق الموقع (م)", { exact: true });
  const link = pin.getByLabel("الصق رابط الخريطة", { exact: true });
  const saved = page.getByText("حُفظت", { exact: true });
  await expect(add).toBeVisible();
  await expect(lat).toHaveCount(0);
  await add.click();
  await expect(link).toBeFocused();
  await expect(pin.getByText(/^يُستخدم فقط لرصد عمليات المسح البعيدة/)).toBeAttached();
  await expect(radius).toHaveValue("1000");
  // A map link fills both numbers. A short one holds none, and says so once it is left.
  await link.fill("https://maps.app.goo.gl/x7Kf2abC9");
  await lat.focus();
  await expect(pin.getByRole("alert")).toContainText("انسخ عنوانه الكامل");
  await expect(lat).toHaveValue("");
  await link.fill(
    "https://www.google.com/maps/place/Oasis/@24.70,46.60,15z/data=!3d24.7136!4d46.6753",
  );
  await expect(lat).toHaveValue("24.7136");
  await expect(lng).toHaveValue("46.6753");
  await radius.fill("1,500");
  await expect(radius).toHaveValue("1500");
  await page.getByRole("button", SAVE_EVENT).click();
  await expect(saved).toBeVisible();

  // Saved, it is one line again, and the paste field is empty when it is opened the next time.
  await expect(pin).toContainText("24.7136, 46.6753");
  await expect(pin).toContainText("1,500 م");
  await expect(lat).toHaveCount(0);
  await page.reload();
  await pin.getByRole("button", { name: `تعديل: ${VENUE_PIN}` }).click();
  await expect(link).toHaveValue("");
  await expect(lat).toHaveValue("24.7136");
  await expect(lng).toHaveValue("46.6753");
  await expect(radius).toHaveValue("1500");

  // Half a pin is named before anything is sent.
  await lng.fill("");
  await page.getByRole("button", SAVE_EVENT).click();
  await expect(pin.getByRole("alert")).toContainText("إلى 180");
  await expect(lng).toBeFocused();

  await lat.fill("");
  await page.getByRole("button", SAVE_EVENT).click();
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(add).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("a scan quest takes an optional place and keeps it; the location type waits for the platform switch", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);

  // The platform's location switch is off by default: the type is not offered.
  const kinds = await openKinds(page);
  await expect(kinds.getByRole("button", { name: KINDS.scan_qr, exact: true })).toBeVisible();
  await expect(kinds.getByRole("button", { name: KINDS.location, exact: true })).toHaveCount(0);

  const form = await newQuest(page, "scan_qr", "بوابة الدخول");
  await openFold(form, PLACE_TIME);
  const pin = (label: string) =>
    form.getByRole("group", { name: PLACE_PIN }).getByRole("textbox", { name: label, exact: true });
  await expect(form.getByText(/^اختياري: نقطة المكان ونصف قطره/)).toBeAttached();
  await expect(pin(PLACE_RADIUS)).toHaveCount(0);
  await pin(LAT).fill("24.7136");
  await pressAdd(form);
  // Half a pin is named before anything is sent, at the half that is missing.
  await expect(form.getByText("أدخل رقمًا بين -180 و180.")).toBeVisible();
  await expect(pin(LNG)).toBeFocused();

  await pin(LNG).fill("46.6753");
  await pin(PLACE_RADIUS).fill("150");
  await addQuest(form);
  await expect(questRow(page, "بوابة الدخول")).toBeVisible();

  // A quest with a place shows it at once.
  const saved = await openForm(page, "بوابة الدخول");
  await expect(saved.getByRole("textbox", { name: LAT, exact: true })).toBeVisible();
  await expect(saved.getByRole("textbox", { name: LAT, exact: true })).toHaveValue("24.7136");
  await expect(saved.getByRole("textbox", { name: LNG, exact: true })).toHaveValue("46.6753");
  await expect(saved.getByRole("textbox", { name: PLACE_RADIUS })).toHaveValue("150");
  await expectNoSidewaysScroll(page);

  // Clearing both numbers removes the place.
  await saved.getByRole("textbox", { name: LAT, exact: true }).fill("");
  await saved.getByRole("textbox", { name: LNG, exact: true }).fill("");
  await save(saved);
  const again = await openForm(page, "بوابة الدخول");
  await openFold(again, PLACE_TIME);
  await expect(again.getByRole("textbox", { name: LAT, exact: true })).toHaveValue("");
});

test("the Flags page words a far-from-venue case and an impossible-speed case", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  await openBuilder(page, info.project.name);
  const eventId = /\/events\/([0-9a-f-]{36})\/quests/.exec(page.url())?.[1];
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const seeded = await request.post(`http://127.0.0.1:${CONTROL_PORT}/location-flagged`, {
    data: { eventId, usernames: [`far_${tag}`, `fast_${tag}`] },
  });
  expect(seeded.status()).toBe(204);

  await page.goto(page.url().replace(/\/quests$/, "/flags"));
  await expect(page.getByRole("heading", { name: "نشاط مريب", level: 1 })).toBeVisible();

  // A row says why it is there; the case opens beside the list with each scan it is built on.
  const row = (name: string) => page.getByRole("listitem").filter({ hasText: name }).first();
  const openCase = async (name: string) => {
    await page.getByRole("button", { name: `مراجعة: ${name}`, exact: true }).click();
    return page.getByRole("dialog", { name });
  };
  await expect(row(`@far_${tag}`)).toContainText("بعيد عن مكان الفعالية (1)");
  const far = await openCase(`@far_${tag}`);
  await expect(far.getByText("على بُعد 2.4 كم من مكان الفعالية (±30 م)")).toBeVisible();
  await expect(far.getByText("أبلغ الجوال عن موقع مزيّف")).toBeVisible();
  await far.getByRole("button", { name: "إغلاق", exact: true }).click();
  await expect(far).toHaveCount(0);

  await expect(row(`@fast_${tag}`)).toContainText("تنقّل أسرع من الممكن (2)");
  const fast = await openCase(`@fast_${tag}`);
  await expect(fast.getByText("910 م خلال 40 ث من المكان السابق")).toBeVisible();
  await expect(fast.getByText("البوابة أ")).toBeVisible();
  await expectNoSidewaysScroll(page);
});
