import { expect, test } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { openFromMenu, openMore, openPageMenu } from "#e2e/nav.ts";

/**
 * The rewards shop (T-201, T-206): the first item asks for the prize desk's place, one table sets the stock, the desk
 * keeps its hours, the shop has its settings, and a reward leaves the shelf; a digital one counts its codes.
 */
test("the organizer builds the rewards shop", async ({ page }, info) => {
  test.setTimeout(120_000);
  await openBuilder(page, info.project.name);
  await openFromMenu(page, "متجر الجوائز");

  const main = page.getByRole("main");
  const drawer = page.getByRole("dialog");
  const said = (text: string) => page.getByRole("status").filter({ hasText: text });
  const save = drawer.getByRole("button", { name: "حفظ", exact: true });
  const add = async () => {
    await main.getByRole("button", { name: "إضافة جائزة", exact: true }).first().click();
    await expect(drawer.getByRole("heading", { name: "جائزة جديدة" })).toBeVisible();
  };
  const send = drawer.getByRole("button", { name: "إضافة جائزة", exact: true });
  await expect(main.getByText("لا جوائز بعد")).toBeVisible();

  // What is missing is said under its field: a name, and the prize desk's place for the first item (FR-1716).
  await add();
  await send.click();
  await expect(drawer.getByText("اكتبه بالعربية أو الإنجليزية.")).toHaveCount(2);
  for (const pair of ["الاسم", "مكان المكتب"]) {
    // oxlint-disable-next-line no-await-in-loop -- one form, each pair named when it is wrong.
    await expect(drawer.getByLabel(`${pair} بالعربية`, { exact: true })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  }
  await expect(drawer.getByLabel("الاسم بالعربية")).toBeFocused();

  await drawer.getByLabel("الاسم بالعربية").fill("هودي الفعالية");
  await drawer.getByLabel("الاسم بالإنجليزية").fill("Event hoodie");
  await drawer.getByLabel("السعر (نقاط)").fill("250");
  await drawer.getByLabel("الكمية").fill("3");
  await drawer.getByLabel("مكان المكتب بالعربية").fill("القاعة ب");
  await send.click();
  await expect(said("أُضيفت الجائزة")).toBeVisible();
  await expect(drawer).toBeHidden();
  await expect(main.getByText("المتبقي: 3", { exact: true })).toBeVisible();

  // One table sets how many there are of everything (OD-24).
  await main.getByRole("button", { name: "تحديد المخزون" }).click();
  await drawer.getByLabel("هودي الفعالية").fill("8");
  await save.click();
  await expect(drawer).toBeHidden();
  await expect(main.getByText("المتبقي: 8", { exact: true })).toBeVisible();

  // The desk: its hours as windows, and who begins a hand-over (ADR-150).
  const openDesk = () => main.getByRole("link", { name: "مكتب الجوائز" }).click();
  await openDesk();
  await expect(drawer.getByLabel("مكان المكتب بالعربية")).toHaveValue("القاعة ب");
  await drawer.getByRole("checkbox", { name: "تحديد ساعات عمل للمكتب" }).check();
  await drawer.getByLabel("يفتح").fill("2030-11-01T22:00");
  await drawer.getByLabel("يغلق").fill("2030-11-01T18:00");
  await save.click();
  await expect(drawer.getByRole("alert")).toHaveText(
    "أضف من فترة إلى 14 فترة بالترتيب، تُغلق كل منها بعد أن تفتح ولا تتداخل مع التالية.",
  );
  await drawer.getByLabel("يفتح").fill("2030-11-01T16:00");
  await drawer.getByLabel("يغلق").fill("2030-11-01T22:00");
  await drawer.getByRole("radio", { name: "يبدأ من المكتب" }).check();
  await save.click();
  await expect(drawer).toBeHidden();
  await page.reload();
  await openDesk();
  await expect(drawer.getByLabel("يفتح")).toHaveValue("2030-11-01T16:00");
  await expect(drawer.getByRole("radio", { name: "يبدأ من المكتب" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();

  // The shop's settings; the owner chooses before the start whether spending lowers the ranking (T-219).
  const openSettings = async () => {
    const menu = await openPageMenu(page);
    await menu.getByRole("menuitem", { name: "إعدادات المتجر" }).click();
  };
  const pickup = drawer.getByRole("combobox", { name: "مهلة الاستلام" });
  const spendRank = drawer.getByRole("checkbox", { name: "الاستبدال من المتجر يخفض نقاط الترتيب" });
  await openSettings();
  await expect(spendRank).not.toBeChecked();
  await pickup.selectOption("120");
  await spendRank.check();
  await save.click();
  await expect(drawer).toBeHidden();
  await page.reload();
  await openSettings();
  await expect(pickup).toHaveValue("120");
  await expect(spendRank).toBeChecked();

  // Turning the reservation of prizes off asks first (T-612, FR-1834): then the desk hands them out after a scan.
  const reservation = drawer.getByRole("checkbox", { name: "حجز الجوائز من التطبيق" });
  await expect(reservation).toBeChecked();
  await reservation.uncheck();
  await save.click();
  const askOff = page.getByRole("alertdialog");
  await expect(askOff).toContainText("إيقاف حجز الجوائز؟");
  await expect(askOff).toContainText("الحجوزات السابقة تبقى صالحة.");
  await askOff.getByRole("button", { name: "إيقاف الحجز" }).click();
  await expect(drawer).toBeHidden();
  await page.reload();
  await openSettings();
  await expect(reservation).not.toBeChecked();
  await reservation.check();
  await save.click();
  await expect(drawer).toBeHidden();

  await (await openMore(page, "هودي الفعالية")).getByRole("menuitem", { name: "إزالة" }).click();
  const askRemove = page.getByRole("alertdialog");
  await expect(askRemove).toContainText("هودي الفعالية");
  await askRemove.getByRole("button", { name: "إزالة", exact: true }).click();
  await expect(said("أُزيلت الجائزة")).toBeVisible();
  await expect(main.getByText("لا جوائز بعد")).toBeVisible();

  // A digital reward has as many as it has codes, and says so until it has some (T-203).
  await add();
  await drawer.getByRole("radio", { name: "جائزة رقمية" }).check();
  await expect(drawer.getByLabel("الكمية")).toHaveCount(0);
  await drawer.getByLabel("الاسم بالعربية").fill("بطاقة إهداء");
  await drawer.getByLabel("السعر (نقاط)").fill("100");
  await send.click();
  await expect(drawer).toBeHidden();
  await expect(main.getByText("بلا رموز")).toBeVisible();

  await main.getByRole("button", { name: "إضافة رموز: بطاقة إهداء" }).click();
  const codes = Array.from({ length: 30 }, (_, i) => `GIFT-${i}`);
  await drawer
    .getByRole("textbox", { name: "الرموز، رمز في كل سطر" })
    .fill([...codes, "GIFT-0"].join("\n"));
  await save.click();
  await expect(said("الرموز المضافة: 30. المكررة ولم تُضف: 1.")).toBeVisible();
  await expect(drawer).toBeHidden();
  await expect(main.getByText("المتبقي: 30", { exact: true })).toBeVisible();
  await expect(main.getByText("بلا رموز")).toHaveCount(0);
});
