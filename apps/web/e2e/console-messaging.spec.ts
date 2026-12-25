import { expect, test, type Page } from "@playwright/test";
import { openBuilder } from "#e2e/builder.ts";
import { CHANGED_MEANWHILE, colleague, heldBy } from "#e2e/colleague.ts";
import { openPageMenu } from "#e2e/nav.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/**
 * The console's message templates and support contact (T-706, FR-1780, FR-1731), desktop and phone, English and Arabic.
 * The contact is one row shared by the runs, so every project saves the same details.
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

/** Puts back what a test and its colleague changed, whatever state it ended in. */
let putBack: (() => Promise<void>) | undefined;
test.afterEach(async () => {
  const restore = putBack;
  putBack = undefined;
  await restore?.();
});

test("in English the one saved text of a push is checked, saved and put back", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/messages");
  await expect(page.getByRole("heading", { name: "Messages and contact", level: 1 })).toBeVisible();
  const open = async () =>
    (await openPageMenu(page)).getByRole("menuitem", { name: "Text of a group message" }).click();
  const drawer = page.getByRole("dialog", { name: "Text of a group message" });
  await open();
  const english = drawer.getByLabel("Text in English");
  const before = await english.inputValue();
  await english.fill("A new offer for {name}.");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    drawer.getByText("It holds a placeholder this template doesn't take."),
  ).toBeVisible();
  await expect(english).toBeFocused();
  await expectNoSidewaysScroll(page);

  await english.fill("A fresh offer is waiting for you.");
  await drawer.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await open();
  await expect(english).toHaveValue("A fresh offer is waiting for you.");
  await drawer.getByRole("button", { name: "More actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Undo the last change" }).click();
  await expect(drawer).toBeHidden();
  await expect
    .poll(async () => {
      const read = await page.request.get("/v1/admin/message-templates");
      return JSON.stringify(await read.json());
    })
    .toContain(JSON.stringify(before).slice(1, -1));
});

test("in Arabic the support contact is saved and the contact page shows only what is set", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/messages");
  await expect(page.getByRole("heading", { name: "الرسائل والتواصل", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: "التواصل", exact: true }).click();
  await page.getByRole("button", { name: "تعديل: دعم اللاعبين" }).click();

  const drawer = page.getByRole("dialog", { name: "دعم اللاعبين" });
  await drawer.getByLabel("واتساب").fill("0501234567");
  await drawer.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(drawer.getByText("اكتب الرقم بالصيغة الدولية")).toBeVisible();
  await drawer.getByLabel("واتساب").fill("+966501234567");
  await drawer.getByLabel("رقم الهاتف").fill("");
  await drawer.getByLabel("البريد الإلكتروني").fill(`help-${info.project.name}@questify.sa`);
  await drawer.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole("region", { name: "دعم اللاعبين" })).toContainText("+966501234567");

  // Where the team's own mail about reports goes stands beside it.
  await page.getByRole("button", { name: "تعديل: عناوين الإشراف" }).click();
  const moderation = page.getByRole("dialog", { name: "عناوين الإشراف" });
  await moderation.getByLabel("بريد البلاغات العاجلة").fill("alerts@questify.test");
  await moderation.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(moderation).toBeHidden();
  await expect(page.getByRole("region", { name: "عناوين الإشراف" })).toContainText(
    "alerts@questify.test",
  );

  await page.goto("/ar/contact");
  const ways = page.getByTestId("contact-ways");
  await expect(ways.getByRole("link", { name: "+966501234567" })).toHaveAttribute(
    "href",
    "https://wa.me/966501234567",
  );
  await expect(
    ways.getByRole("link", { name: `help-${info.project.name}@questify.sa` }),
  ).toHaveAttribute("href", `mailto:help-${info.project.name}@questify.sa`);
  await expect(ways.getByText("الهاتف")).toHaveCount(0);
  await expectNoSidewaysScroll(page);
});

test("in English a push to a group marks a bad text and is not sent while nobody would get it", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/messages");
  await page.getByRole("button", { name: "New push" }).click();

  const drawer = page.getByRole("dialog", { name: "New push" });
  await drawer.getByRole("radio", { name: "Opted in to offers" }).check();
  await drawer.getByLabel("City", { exact: true }).selectOption({ label: "Al Baha" });
  await drawer.getByLabel("Title in English").fill("Weekend offer");
  await drawer.getByLabel("Title in Arabic").fill("عرض نهاية الأسبوع");
  await drawer.getByLabel("Text in Arabic").fill("تحدٍّ جديد بانتظارك.");
  await drawer.getByLabel("Text in English").fill("Win at https://example.com now");
  await drawer.getByRole("button", { name: "Send the push" }).click();
  await expect(drawer.getByText("Links, email addresses and a dot between letters")).toBeVisible();
  await expect(drawer.getByLabel("Text in English")).toBeFocused();

  // Nobody in that city said yes to offers: it says so under the city, and nothing is asked or sent.
  await drawer.getByLabel("Text in English").fill("A new challenge is waiting.");
  await drawer.getByRole("button", { name: "Send the push" }).click();
  await expect(drawer.getByText("Nobody would get this push now.")).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expectNoSidewaysScroll(page);
  await drawer.getByLabel("City", { exact: true }).selectOption({ label: "Any city" });
  await expect(drawer.getByText("Nobody would get this push now.")).toHaveCount(0);

  // What was written is asked about before it is thrown away.
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
});

test("in Arabic a push to a group reads right to left and keeps each text in its own direction", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/ar/console/messages");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: "إشعار جديد" }).click();

  const drawer = page.getByRole("dialog", { name: "إشعار جديد" });
  await expect(drawer.getByRole("textbox", { name: "رمز انضمام الفعالية" })).toHaveAttribute(
    "dir",
    "ltr",
  );
  await expect(drawer.getByLabel("العنوان بالعربية")).toHaveAttribute("dir", "rtl");
  await expect(drawer.getByLabel("العنوان بالإنجليزية")).toHaveAttribute("dir", "ltr");
  await drawer.getByRole("radio", { name: "المشتركون في العروض" }).check();
  await drawer.getByLabel("العنوان بالعربية").fill("عرض");
  await drawer.getByLabel("العنوان بالإنجليزية").fill("Offer");
  await drawer.getByLabel("النص بالعربية").fill("English");
  await drawer.getByLabel("النص بالإنجليزية").fill("A new challenge is waiting.");
  await drawer.getByRole("button", { name: "إرسال الإشعار" }).click();
  await expect(drawer.getByText("اكتب النص بلغة الحقل.")).toBeVisible();
  await expectNoSidewaysScroll(page);
});

type Both = { ar: string; en: string };

test("the saved text of a push keeps what a colleague wrote in the field beside mine", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/messages");
  type Text = { key: string; title: Both | null; body: Both };
  const now = async () => {
    const { templates } = await heldBy<{ templates: Text[] }>(page, "/message-templates");
    const { title, body } = templates.find(({ key }) => key === "promo_push") as Text;
    return { title, body };
  };
  const was = await now();
  const theirs = (text: object) =>
    colleague(page, "PUT", "/message-templates/promo_push", { ...was, ...text });
  putBack = () => theirs({});
  await (
    await openPageMenu(page)
  )
    .getByRole("menuitem", { name: "Text of a group message" })
    .click();
  const drawer = page.getByRole("dialog", { name: "Text of a group message" });
  const english = drawer.getByLabel("Text in English");
  await english.fill("Mine is about the weekend.");
  await theirs({ title: { ar: "عنوانهم", en: "Their title" } });
  const save = drawer.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(drawer.getByLabel("Title in English")).toHaveValue("Their title");
  await expect(english).toHaveValue("Mine is about the weekend.");
  expect(await now()).toMatchObject({ title: { en: "Their title" }, body: was.body });
  await save.click();
  await expect(drawer).toBeHidden();
  expect(await now()).toMatchObject({
    title: { en: "Their title" },
    body: { ar: was.body.ar, en: "Mine is about the weekend." },
  });

  await theirs({ body: { ...was.body, en: "Their last words." } });
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  expect((await now()).body.en).toBe("Their last words.");
});

test("both ways to reach Questify keep what a colleague filled in beside mine", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await asAdmin(page, info.project.name);
  await page.goto("/en/console/messages");
  await page.getByRole("button", { name: "Contact", exact: true }).click();
  type Contact = { whatsapp: string | null; phone: string | null; email: string | null };
  type Addresses = { alertEmail: string | null; appealEmail: string | null };
  const contactNow = async () => {
    const { contact } = await heldBy<{ contact: Contact }>(page, "/support-contact");
    return { whatsapp: contact.whatsapp, phone: contact.phone, email: contact.email };
  };
  const addressesNow = async () => {
    const { alertEmail, appealEmail } = await heldBy<Addresses>(page, "/moderation-addresses");
    return { alertEmail, appealEmail };
  };
  const [contact, addresses] = [await contactNow(), await addressesNow()];
  putBack = async () => {
    await colleague(page, "PUT", "/support-contact", contact);
    await colleague(page, "PUT", "/moderation-addresses", addresses);
  };

  await page.getByRole("button", { name: "Edit: Player support" }).click();
  const support = page.getByRole("dialog", { name: "Player support" });
  await support.getByLabel("Email").fill("mine@questify.test");
  await colleague(page, "PUT", "/support-contact", { ...contact, phone: "+966500000009" });
  await support.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(support.getByLabel("Phone number")).toHaveValue("+966500000009");
  await support.getByRole("button", { name: "Save", exact: true }).click();
  await expect(support).toBeHidden();
  expect(await contactNow()).toEqual({
    ...contact,
    phone: "+966500000009",
    email: "mine@questify.test",
  });

  await page.getByRole("button", { name: "Edit: Moderation addresses" }).click();
  const moderation = page.getByRole("dialog", { name: "Moderation addresses" });
  await moderation.getByLabel("Urgent reports go to").fill("alerts-mine@questify.test");
  await colleague(page, "PUT", "/moderation-addresses", {
    ...addresses,
    appealEmail: "appeals-theirs@questify.test",
  });
  await moderation.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(CHANGED_MEANWHILE)).toBeVisible();
  await expect(moderation.getByLabel("Ban appeals go to")).toHaveValue(
    "appeals-theirs@questify.test",
  );
  await moderation.getByRole("button", { name: "Save", exact: true }).click();
  await expect(moderation).toBeHidden();
  expect(await addressesNow()).toEqual({
    alertEmail: "alerts-mine@questify.test",
    appealEmail: "appeals-theirs@questify.test",
  });
});
