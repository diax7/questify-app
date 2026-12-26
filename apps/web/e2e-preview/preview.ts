import { randomUUID } from "node:crypto";
import { expect, type Locator, type Page } from "@playwright/test";
import {
  createTranslator,
  DEFAULT_TERMS,
  MESSAGES,
  wordParams,
  type Language,
  type MessageKey,
} from "@questify/shared";
import { freshAddress } from "#e2e/mail.ts";

const API = process.env["PREVIEW_API"] ?? "http://127.0.0.1:4210";
const INBOX = process.env["PREVIEW_INBOX"] ?? "http://127.0.0.1:4211/mail";
const translate = createTranslator(MESSAGES);

/** One screen text, with the event words at their defaults. */
export const words = (key: MessageKey, language: Language, more: Record<string, string> = {}) =>
  translate(key, language, { ...wordParams(DEFAULT_TERMS, language), ...more });

type Inbox = Readonly<{ eventId: string; codes: Record<string, string> }>;
export const inbox = async (): Promise<Inbox> => (await fetch(INBOX)).json() as Promise<Inbox>;

/** The newest code sent to this address that differs from `previous`. */
export async function codeFor(email: string, previous?: string): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(async () => (code = (await inbox()).codes[email]) !== undefined && code !== previous, {
      timeout: 15_000,
    })
    .toBe(true);
  return code ?? "";
}

/** The visible element with exactly this text; the app keeps the screen below in the page while a sheet is open. */
export const shown = (page: Page, text: string): Locator =>
  page.getByText(text, { exact: true }).filter({ visible: true }).last();

/** The page is there: these words stand on it, or name one of its buttons that is only a sign, such as "Back". */
export async function arrived(page: Page, name: string, ready: string): Promise<void> {
  const sign = page.getByText(ready).or(page.getByLabel(ready));
  await expect(sign.filter({ visible: true }).first(), name).toBeVisible();
}

/** The screen has finished loading: every loading state of the app carries the same words, as text or as a label. */
export async function settled(page: Page, language: Language): Promise<void> {
  const loading = words("common.loading", language);
  await expect(
    page.getByText(loading).or(page.getByLabel(loading)).filter({ visible: true }),
  ).toHaveCount(0, { timeout: 15_000 });
}

/** The open sheet. */
export const sheet = (page: Page): Locator => page.getByRole("dialog").last();

/** A new level is celebrated wherever the player is when the server tells of it; they go on with "Continue". */
async function celebrates(page: Page, language: Language): Promise<void> {
  const name = new RegExp(`^${words("level.number", language, { level: String.raw`\d+` })}$`, "u");
  const party = page.getByRole("dialog", { name });
  await page.addLocatorHandler(party, () =>
    party.getByRole("button", { name: words("common.continue", language), exact: true }).click(),
  );
}

/** A new player joins the trail by its code, by email, and lands on the event. */
export async function joinTrail(page: Page, language: Language): Promise<string> {
  const text = (key: MessageKey) => words(key, language);
  await freshAddress(page);
  await celebrates(page, language);
  const username = `trail${Date.now() % 10_000_000}`;
  const email = `${username}@lantern.test`;
  await page.goto("/play/join/LANTERN");
  await expect(page.locator("html")).toHaveAttribute("dir", language === "ar" ? "rtl" : "ltr");
  for (const key of ["joinCard.join", "signIn.useEmail"] as const) {
    await shown(page, text(key)).click();
  }
  await page.getByLabel(text("signIn.email"), { exact: true }).fill(email);
  await shown(page, text("arrival.acceptAndSend")).click();
  // The code goes out by itself with its sixth digit.
  await page.getByLabel(text("signIn.code"), { exact: true }).fill(await codeFor(email));
  await page.getByRole("radio", { name: text("avatar.fox"), exact: true }).click();
  await page.getByLabel(text("signIn.username"), { exact: true }).fill(username);
  await page.getByLabel(text("signIn.birthYear"), { exact: true }).fill("1995");
  await shown(page, text("signIn.create")).click();
  // One tap into the event: under its open gate, or on the story that follows it by itself on a new phone.
  await shown(page, text("arrival.goIn")).click();
  await expect(page).toHaveURL(/\/play\/event\//u);
  return username;
}

async function call<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  const answer = await fetch(API + path, {
    method,
    headers: {
      "content-type": "application/json",
      "idempotency-key": randomUUID(),
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!answer.ok) throw new Error(`${method} ${path} answered ${answer.status}`);
  return (await answer.json()) as T;
}

type Item = Readonly<{ id: string; name: { en: string | null } }>;

let guide: Promise<string> | undefined;

/** The prize desk's guide, signed in once per run: a mailbox gets only a few codes an hour. */
async function signInGuide(): Promise<string> {
  const { codes } = await inbox();
  const value = "operator@lantern.test";
  const { documents } = await call<{ documents: { document: string; version: string }[] }>(
    "GET",
    "/v1/legal",
  );
  const version = (name: string) => documents.find((one) => one.document === name)?.version;
  const accept = { terms: version("terms_of_use"), privacy: version("privacy_policy") };
  const { challengeToken } = await call<{ challengeToken: string }>("POST", "/v1/auth/code", {
    channel: "email",
    value,
    accept,
  });
  const { accessToken } = await call<{ accessToken: string }>("POST", "/v1/auth/verify", {
    challengeToken,
    code: await codeFor(value, codes[value]),
  });
  return accessToken;
}

/** The guide hands the prize over. Their screens are native only, so this one speaks to the API. */
export async function handOver(username: string, prize: string): Promise<void> {
  const accessToken = await (guide ??= signInGuide());
  const { eventId } = await inbox();
  const found = await call<{ items: Item[] }>(
    "POST",
    `/v1/operator/events/${eventId}/desk/find`,
    { query: username },
    accessToken,
  );
  const item = found.items.find((one) => one.name.en === prize);
  expect(item, `the desk sees ${prize} for @${username}`).toBeDefined();
  await call("POST", `/v1/operator/redemptions/${item?.id}/hand-over`, {}, accessToken);
}
