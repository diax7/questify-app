import { readFileSync } from "node:fs";
import { expect, type Page, type TestInfo } from "@playwright/test";
import { CODES_FILE } from "#e2e/paths.ts";

/** The seeded password of every e2e account (apps/api/test/e2e-server.ts). */
export const PASSWORD = "correct horse battery staple";
/** A password the e2e API's breach list knows. */
export const BREACHED_PASSWORD = "this one was in a breach 2019";

let addressCounter = 0;
/** Each worker picks its own second octet at random, so their addresses never meet. */
const ADDRESS_BLOCK = Math.floor(Math.random() * 256);

/** Each test gets its own client address, so the API's per-address throttles never cross tests. */
export async function freshAddress(page: Page): Promise<void> {
  addressCounter += 1;
  await page.setExtraHTTPHeaders({
    // Octets stay 0-255 on long runs: a last octet past 255 was invalid and fell into one shared sign-up throttle.
    "x-forwarded-for": `10.${ADDRESS_BLOCK}.${Math.floor(addressCounter / 250)}.${(addressCounter % 250) + 1}`,
  });
}

/** The account for this test and browser size (created by apps/api/test/e2e-server.ts). */
export const account = (name: string, info: TestInfo): string =>
  `${name}.${info.project.name}@najd.test`;

type Mailbox = Readonly<{ codes: Record<string, string>; links: Record<string, string> }>;

function readMailbox(file = CODES_FILE): Mailbox {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Mailbox;
  } catch {
    return { codes: {}, links: {} };
  }
}

/** The last code emailed to this address so far, without waiting; `file` as for `codeFor`. */
export const lastCodeFor = (email: string, file = CODES_FILE): string | undefined =>
  readMailbox(file).codes[email];

/**
 * The code emailed to this address, waiting for the API to send it (it answers before the email goes out). With
 * `previous`, waits for a newer code than that one, for a second sign-in of the same account. `file` is another e2e
 * API's mailbox (the console host's pair, T-810d).
 */
export async function codeFor(
  email: string,
  previous?: string,
  file = CODES_FILE,
): Promise<string> {
  const fresh = (): string | undefined => {
    const code = readMailbox(file).codes[email];
    return code === previous ? undefined : code;
  };
  await expect.poll(fresh, { timeout: 30_000 }).toMatch(/^[0-9]{6}$/);
  return fresh() ?? "";
}

/** The newest private link emailed to this address that differs from `previous`. */
export async function linkFor(email: string, previous?: string): Promise<string> {
  const fresh = (): string | undefined => {
    const link = readMailbox().links[email];
    return link === previous ? undefined : link;
  };
  await expect
    .poll(fresh, { timeout: 30_000 })
    .toMatch(/\/(?:reset-password|invite|email-change(?:\/stop)?|account-back)#token=/);
  return fresh() ?? "";
}

/** The two steps of the sign-in page that is open. Where they lead is the caller's to check. */
export async function signInHere(page: Page, email: string, password = PASSWORD): Promise<void> {
  const previous = lastCodeFor(email);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Email sign-in code" }).click();
  await page.getByRole("textbox", { name: "Sign-in code" }).fill(await codeFor(email, previous));
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Signs in through the two steps and waits for the home page. */
export async function signIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto("/en/sign-in");
  await signInHere(page, email, password);
  await expect(page).toHaveURL(/\/en$/);
}

/** Accepts the three documents an organizer agrees to. */
export async function acceptDocuments(page: Page): Promise<void> {
  await page.getByLabel("I accept the organizer terms").check();
  await page.getByLabel("I accept the data processing agreement").check();
  await page.getByLabel("I accept the content rules").check();
}

/** The two steps of the sign-up page that is open: a new organizer, whose owner is then signed in at home. */
export async function signUpHere(
  page: Page,
  organizer: string,
  email: string,
  password: string,
): Promise<void> {
  await page.getByLabel("Organizer name", { exact: true }).fill(organizer);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Type the password again", { exact: true }).fill(password);
  await acceptDocuments(page);
  await page.getByRole("button", { name: "Create the account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByRole("textbox", { name: "Code", exact: true }).fill(await codeFor(email));
  await page.getByRole("button", { name: "Create the account" }).click();
  await expect(page).toHaveURL(/\/en$/);
}

/** Signs up as a new organizer and waits for the home page. */
export async function signUp(
  page: Page,
  organizer: string,
  email: string,
  password: string,
): Promise<void> {
  await page.goto("/en/sign-up");
  await signUpHere(page, organizer, email, password);
}
