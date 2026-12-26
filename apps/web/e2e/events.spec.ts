import { expect, test, type Page } from "@playwright/test";
import { freshAddress, signUp } from "#e2e/mail.ts";
import { closeMenu, openFromMenu, openMore } from "#e2e/nav.ts";
import { makeEvent, type Event } from "#e2e/new-event.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const PASSWORD = "an organizer's own pass phrase";

/** Signs up as a new organizer's owner and lands on the home page. */
async function signUpOwner(page: Page, project: string): Promise<void> {
  // A page error (a hydration mismatch among them) fails the test.
  page.on("pageerror", (error) => {
    throw error;
  });
  const email = `events.${project}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@riyadh.test`;
  await freshAddress(page);
  await signUp(page, "Najd Events Co", email, PASSWORD);
}

/** The address of one event's pages. */
const pagesOf = ({ organizerId, eventId }: Event, language: "ar" | "en"): string =>
  `/${language}/organizers/${organizerId}/events/${eventId}`;

/** Saves the open form. Its button is there only while something is not saved. */
async function save(page: Page): Promise<void> {
  const button = page.getByRole("button", { name: /^(Save|حفظ)$/ });
  await button.click();
  await expect(button).toHaveCount(0);
}

/**
 * A new event (OD-22, OD-23, FR-1001): one press on Home and five fields, its look after that on the event's own
 * address, and what is wrong said under its field only once somebody has left it or pressed Create.
 */
test("an owner has an event after one press and five fields, renames it, and deletes it after confirming", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await signUpOwner(page, info.project.name);
  await page.getByRole("link", { name: "Start blank" }).click();
  await expect(page).toHaveURL(/\/events\/new\?step=basics$/);

  // Both languages stand there from the start, and one is enough (ADR-898).
  await expect(page.getByLabel("Name in Arabic", { exact: true })).toBeVisible();
  const name = page.getByLabel("Name in English", { exact: true });
  await expect(name).toBeFocused();
  await name.fill("Najd Meetup");
  await page.getByRole("button", { name: /^Time zone: / }).click();
  await page.getByRole("combobox", { name: "Time zone" }).selectOption("Asia/Dubai");
  await page.getByLabel("Starts", { exact: true }).fill("2030-11-01T09:00");
  await page.getByLabel("Ends", { exact: true }).fill("2030-11-01T17:00");
  await page.getByRole("radio", { name: "Workplace" }).check();
  await page.getByLabel("Venue in English", { exact: true }).fill("Hall B");
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Create event" }).click();

  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}\?step=look$/);
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Najd Meetup", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Not activated yet" })).toBeVisible();

  await openFromMenu(page, "Details");
  await expect(page.getByLabel("Starts", { exact: true })).toHaveValue("2030-11-01T09:00");
  await expect(page.getByRole("button", { name: "Time zone: Dubai time" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Workplace" })).toBeChecked();
  await expect(page.getByLabel("Venue in English", { exact: true })).toHaveValue("Hall B");
  await page.getByLabel("Name in English", { exact: true }).fill("Najd Summit");
  await save(page);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.goto(page.url().replace(/\/[0-9a-f-]{36}\/details$/, ""));
  await expect(page.getByRole("link", { name: "Najd Summit" })).toBeVisible();
  await expect(page.getByText("1 Nov 2030")).toBeVisible();
  await (await openMore(page, "Najd Summit")).getByRole("menuitem", { name: "Delete" }).click();
  const asking = page.getByRole("alertdialog", { name: "Delete this draft?" });
  await expect(asking).toContainText("“Najd Summit” and its settings will be deleted for good.");
  await asking.getByRole("button", { name: "Delete draft" }).click();
  await expect(page.getByText("Deleted", { exact: true })).toBeVisible();
  await expect(page.getByText("No events yet")).toBeVisible();
});

/** A new name for the organizer (ADR-863), asked for where its name stands: refused under its field, there once saved. */
test("an owner renames the organizer from Home; an address is no name, and the field says so", async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await signUpOwner(page, info.project.name);
  const menu = await openMore(page, "Najd Events Co");
  await menu.getByRole("menuitem", { name: "Rename the organizer" }).click();
  const drawer = page.getByRole("dialog", { name: "Rename the organizer" });
  const name = drawer.getByLabel("Organizer name", { exact: true });
  await expect(name).toHaveValue("Najd Events Co");

  await name.fill("www.najd.example.com");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer.getByText(/without links or email addresses/)).toBeVisible();
  await expect(name).toBeFocused();

  await name.fill("Najd Society");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Najd Society", { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.goto("/ar");
  await expect(page.getByRole("button", { name: "إجراءات أخرى: Najd Society" })).toBeVisible();
});

test("says under each field what to do, in Arabic, and Back never leads to a second form", async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await signUpOwner(page, info.project.name);
  await page.goto("/ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("link", { name: "البدء من الصفر" }).click();

  const name = page.getByLabel("الاسم بالعربية", { exact: true });
  await page.getByLabel("تبدأ", { exact: true }).fill("2030-11-01T17:00");
  await page.getByLabel("تنتهي", { exact: true }).fill("2030-11-01T09:00");
  await page.getByRole("button", { name: "إنشاء الفعالية" }).click();
  await expect(page.getByText("اكتبه بالعربية أو الإنجليزية.", { exact: true })).toBeVisible();
  await expect(page.getByText("اجعل وقت النهاية بعد وقت البداية.")).toBeVisible();
  await expect(name).toBeFocused();

  await name.fill("ملتقى نجد");
  await page.getByLabel("تنتهي", { exact: true }).fill("2030-11-01T21:00");
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "إنشاء الفعالية" }).click();
  await expect(page).toHaveURL(/\?step=look$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "ملتقى نجد", level: 1 })).toBeVisible();
});

/** What is typed into a new event is only here until Create (ADR-865): no way out of the step drops it unasked. */
test("keeps what was typed while another start is looked at, and asks before the page is left", async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await signUpOwner(page, info.project.name);
  const blank = page.getByRole("link", { name: "Start blank" });
  await blank.click();
  const english = page.getByLabel("Name in English", { exact: true });
  await english.fill("Najd Meetup");
  const arabic = page.getByLabel("Name in Arabic", { exact: true });
  await arabic.fill("ملتقى نجد");

  // The way back to the first step, by the page's own link and by the browser.
  await page.getByRole("main").getByRole("link", { name: "Start", exact: true }).click();
  await blank.click();
  await expect(english).toHaveValue("Najd Meetup");
  await page.goBack();
  await blank.click();
  await expect(english).toHaveValue("Najd Meetup");
  await expect(arabic).toHaveValue("ملتقى نجد");

  // From the first step it is asked about as well, though nothing of it is to be seen there.
  const question = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
  await page.getByRole("main").getByRole("link", { name: "Start", exact: true }).click();
  await page.getByRole("main").getByRole("link", { name: "All events", exact: true }).click();
  await question.getByRole("button", { name: "Cancel" }).click();

  // And from the fields of another start, where nothing is typed: leaving the page would lose the first one's.
  await page.getByRole("link", { name: /^Conference/ }).click();
  await expect(english).toHaveValue("");
  await openFromMenu(page, "Team");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await closeMenu(page);
  await page.getByRole("main").getByRole("link", { name: "Start", exact: true }).click();
  await blank.click();
  await expect(english).toHaveValue("Najd Meetup");

  await openFromMenu(page, "Team");
  await question.getByRole("button", { name: "Cancel" }).click();
  await closeMenu(page);
  await expect(english).toHaveValue("Najd Meetup");
  await openFromMenu(page, "Team");
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(page).toHaveURL(/\/team$/);
});

test("the owner hides the ranking and shows it again, in Arabic; it stays as saved after a reload", async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await signUpOwner(page, info.project.name);
  const event = await makeEvent(page, { ar: "ملتقى الترتيب" });
  await page.goto(`${pagesOf(event, "ar")}/features`);

  const shown = page.getByRole("checkbox", { name: "إظهار الترتيب في التطبيق" });
  await expect(shown).toBeChecked();
  await shown.uncheck();
  await expect(shown).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(shown).not.toBeChecked();

  // What was not asked about can be taken back from its message.
  await shown.check();
  await expect(shown).toHaveAttribute("aria-busy", "false");
  const today = page.getByRole("checkbox", { name: "إظهار ترتيب اليوم" });
  await expect(today).toBeChecked();
  await today.uncheck();
  await page.getByRole("button", { name: "تراجع" }).click();
  await expect(today).toBeChecked();
  await expect(today).toHaveAttribute("aria-busy", "false");
  await today.uncheck();
  await expect(today).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(today).not.toBeChecked();
  await expect(shown).toBeChecked();
});

test("the shop is switched off while the event runs, and what players still have to collect is said", async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await signUpOwner(page, info.project.name);
  const event = await makeEvent(page, { ar: "ملتقى المتجر" });
  const control = `http://127.0.0.1:${CONTROL_PORT}`;
  // Two players hold a reward they have not collected, a third has theirs already.
  const seeded = await page.request.post(`${control}/analytics-seed`, {
    data: { eventId: event.eventId },
  });
  expect(seeded.status()).toBe(204);
  const live = await page.request.post(`${control}/event-status`, {
    data: { eventId: event.eventId, status: "live" },
  });
  expect(live.status()).toBe(204);

  await page.goto(`${pagesOf(event, "ar")}/features`);
  const shop = page.getByRole("checkbox", { name: "إظهار المتجر في الفعالية" });
  await expect(shop).toBeChecked();
  await shop.click();
  await page.getByRole("alertdialog").getByRole("button", { name: "إيقاف", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "المتجر متوقف. جوائز بانتظار الاستلام: 2" }),
  ).toBeVisible();
  await expect(shop).not.toBeChecked();
});

test("an owner picks the event's city; it goes for an online event and stands as text once the event is live", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await signUpOwner(page, info.project.name);
  const event = await makeEvent(page, { en: "Jeddah Meetup" });
  await page.goto(`${pagesOf(event, "en")}/details`);
  const city = page.getByRole("combobox", { name: "City" });
  await city.selectOption({ label: "Jeddah" });
  await save(page);
  await page.reload();
  await expect(city).toHaveValue("sa-jeddah");

  // An online event has no place: the group goes and the saved city is cleared.
  await page.getByRole("radio", { name: "Online" }).check();
  await expect(city).toHaveCount(0);
  await save(page);
  await page.getByRole("radio", { name: "In person" }).check();
  await expect(city).toHaveValue("");

  // Once the event is live its city and its start are fixed, and stand there in words.
  await city.selectOption({ label: "Abha" });
  await save(page);
  const live = await page.request.post(`http://127.0.0.1:${CONTROL_PORT}/event-status`, {
    data: { eventId: event.eventId, status: "live" },
  });
  expect(live.status()).toBe(204);
  await page.goto(`${pagesOf(event, "ar")}/details`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByText("أبها", { exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "المدينة" })).toHaveCount(0);
  await expect(page.getByLabel("تبدأ", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("تنتهي", { exact: true })).toBeEnabled();
});

test("an owner ticks up to three interests, the fourth is out of reach, and they persist in both languages", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await signUpOwner(page, info.project.name);
  const event = await makeEvent(page, { en: "Sport Night" });
  await page.goto(`${pagesOf(event, "en")}/details`);
  const interest = (name: string) => page.getByRole("checkbox", { name, exact: true });
  for (const name of ["Sport", "Music", "Technology"]) {
    await interest(name).check();
  }
  await expect(page.getByRole("group", { name: /^Interests\s+3 of 3/ })).toBeVisible();
  await expect(interest("Gaming")).toBeDisabled();
  await save(page);

  await interest("Music").uncheck();
  await interest("Gaming").check();
  await save(page);
  await page.reload();
  await expect(interest("Gaming")).toBeChecked();
  await expect(interest("Music")).not.toBeChecked();

  await page.goto(`${pagesOf(event, "ar")}/details`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("group", { name: /^الاهتمامات/ })).toBeVisible();
  await expect(interest("رياضة")).toBeChecked();
  await expect(interest("ألعاب")).toBeChecked();
  await expect(interest("موسيقى")).toBeDisabled();
});
