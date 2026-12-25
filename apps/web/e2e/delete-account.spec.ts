import { expect, test } from "@playwright/test";
import { codeFor, freshAddress } from "#e2e/mail.ts";
import { CONTROL_PORT } from "#e2e/paths.ts";

test("deletes an account from the web page with a code sent to its email, no app needed", async ({
  page,
  request,
}, info) => {
  await freshAddress(page);
  const tag = `${info.project.name.slice(0, 2)}${Date.now() % 1_000_000}`;
  const email = `leaving.${tag}@najd.test`;
  const made = await request.post(`http://127.0.0.1:${CONTROL_PORT}/account`, {
    data: { usernames: [`leaving_${tag}`], email },
  });
  expect(made.status()).toBe(204);

  await page.goto("/en/delete-account");
  await expect(page.getByRole("heading", { name: "Delete your account", level: 1 })).toBeVisible();
  await expect(page.getByText("one-way fingerprint")).toBeVisible();
  await page.getByRole("radio", { name: "Email" }).check();
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("button", { name: "Send a confirmation code" }).click();
  await expect(page.getByRole("status")).toContainText(
    "If an account uses this phone number or email",
  );

  await page.getByRole("textbox", { name: "Code" }).fill("000000");
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "That code isn't correct." }),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Code" }).fill(await codeFor(email));
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("heading", { name: "Delete your account for good?" })).toBeVisible();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("status")).toHaveText("Your account is deleted.");
});

test("answers an unknown contact like a known one, in Arabic and right to left", async ({
  page,
}) => {
  await freshAddress(page);
  await page.goto("/ar/delete-account");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "حذف الحساب", level: 1 })).toBeVisible();
  // A new number for each run: the page asks about one contact once a minute.
  const phone = `055${String(Date.now() % 10_000_000).padStart(7, "0")}`;
  await page.getByRole("textbox", { name: "رقم الجوال" }).fill(phone);
  await page.getByRole("button", { name: "أرسل رمز التأكيد" }).click();
  await expect(page.getByRole("status")).toContainText("إن كان هذا الرقم أو البريد مسجّلًا في حساب");
});

test("counts a wait down on the button, which keeps the focus and works again after it", async ({
  page,
}) => {
  await freshAddress(page);
  let asked = 0;
  await page.route("**/v1/deletion/code", (route) => {
    asked += 1;
    const wait = {
      code: "too_many_attempts",
      message: { ar: "محاولات كثيرة.", en: "Too many attempts." },
      requestId: "e2e",
      details: { retryAfterSeconds: 4 },
    };
    return asked === 1
      ? route.fulfill({ status: 429, json: wait })
      : route.fulfill({ json: { challengeToken: "c".repeat(43), expiresInSeconds: 600 } });
  });
  await page.goto("/en/delete-account");
  await page.getByRole("textbox", { name: "Mobile number" }).fill("0551234567");
  await page.getByRole("button", { name: "Send a confirmation code" }).click();
  const waiting = page.getByRole("button", { name: /0:0\d/ });
  await expect(waiting).toBeVisible();
  await expect(waiting).toBeFocused();
  await page.getByRole("button", { name: "Send a confirmation code" }).click();
  await expect(page.getByRole("textbox", { name: "Code" })).toBeFocused();
  expect(asked).toBe(2);
});

/** An answer that refuses, with made-up words. */
const refused = (code: string, details = {}) => ({
  code,
  message: { ar: "تعذّر ذلك.", en: "Not possible now." },
  requestId: "e2e",
  details,
});

/** A prize that was bought and not handed over yet. */
const PRIZE = {
  redemptionId: "4b7e2c1a-9d3f-4a58-8c06-2f1e5d7a9b30",
  event: { ar: "مهرجان", en: "Tech Fest" },
  item: { ar: "كوب", en: "Mug" },
  rankPrize: false,
};

test("keeps the focus on the last step, and leads to the box while a prize waits", async ({
  page,
}) => {
  await freshAddress(page);
  const answers = [
    { status: 503, json: refused("unavailable") },
    { status: 409, json: refused("handover_pending", { pending: [PRIZE] }) },
    { status: 200, json: {} },
  ];
  const sent: unknown[] = [];
  await page.route("**/v1/deletion/code", (route) =>
    route.fulfill({ json: { challengeToken: "c".repeat(43), expiresInSeconds: 600 } }),
  );
  await page.route("**/v1/deletion/verify", (route) =>
    route.fulfill({ json: { deletionToken: "d".repeat(43), expiresInSeconds: 600, pending: [] } }),
  );
  await page.route("**/v1/deletion/confirm", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill(answers[sent.length - 1] ?? { status: 500 });
  });

  await page.goto("/en/delete-account");
  await page.getByRole("textbox", { name: "Mobile number" }).fill("0551234567");
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "Code" }).fill("123456");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Delete your account for good?" })).toBeFocused();

  // Refused: the same button can be pressed again at once.
  const last = page.getByRole("button", { name: "Delete my account" });
  await last.press("Enter");
  await expect.poll(() => sent.length).toBe(1);
  await expect(last).toHaveAttribute("aria-busy", "false");
  await expect(last).toBeFocused();

  // A prize came in the meantime: it is decided first, whatever is pressed.
  await last.press("Enter");
  const box = page.getByRole("checkbox");
  await expect(box).toBeFocused();
  await expect(last).toHaveAttribute("aria-disabled", "true");
  await last.press("Enter");
  await expect(box).toBeFocused();
  expect(sent).toHaveLength(2);

  await page.keyboard.press("Space");
  await last.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Your account is deleted.");
  expect(sent.at(-1)).toMatchObject({ forfeit: true });
});
