import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { LightMyRequestResponse } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loggerOptions } from "#src/app";
import { createAuthKeys } from "#src/auth/keys";
import { PERSONAL_LINKS_PER_ADDRESS } from "#src/auth/limits";
import { BUCKETS } from "#src/auth/throttle";
import { addAttempts, addressWindow, countAttempts, endCodeWaits } from "#test/support/attempts";
import {
  createStaff,
  freshIp,
  signInFully,
  startApp,
  testConfig,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

type Row = Record<string, unknown>;
type Tokens = { accessToken: string; refreshToken: string; player: { id: string } };
type Verified = Tokens | { isNew: true; signupToken: string };

const ACCEPT = { terms: "0.1", privacy: "0.1" };
const sha = (value: string) => createHash("sha256").update(value).digest();
const masked = (phone: string) => `${phone.slice(0, 5)}•••••${phone.slice(-2)}`;
const isEmail = (contact: string) => contact.includes("@");
const bearer = (tokens: Pick<Tokens, "accessToken">) => ({
  authorization: `Bearer ${tokens.accessToken}`,
});

/**
 * The person's half of getting an account back (ADR-859) over HTTP. The link support sent opens a page that changes
 * nothing; its one button gives the earlier contact back, ends every sign-in and tells the contacts that left. The link
 * is the whole proof, so its answers name no contact in full and are never kept.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("giving a contact back: the person's half", () => {
  let db: TestDatabase;
  let test: TestApp;
  let adminCookie: string;
  let lines: string[] = [];
  let counter = 0;
  const keys = createAuthKeys(testConfig().auth.secret);

  beforeAll(async () => {
    db = await createTestDatabase();
    test = await startApp(db, {
      ...loggerOptions(testConfig()),
      level: "info",
      stream: { write: (line: string) => void lines.push(line) },
    });
    await createStaff(db.owner, { email: "support@questify.test", admin: true });
    adminCookie = await signInFully(test, "support@questify.test");
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });
  beforeEach(async () => {
    await test.deferred.idle();
    lines = [];
    test.sms.next = { kind: "sent" };
    test.mail.failing = false;
    await owner("DELETE FROM auth_throttle WHERE bucket = $1", [BUCKETS.consolePlayerChange]);
  });

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const newPhone = () => {
    counter += 1;
    return `+9665${String(60_000_000 + counter).slice(-8)}`;
  };
  const newEmail = () => {
    counter += 1;
    return `person${counter}@example.test`;
  };

  const post = (
    url: string,
    payload: object,
    headers: Record<string, string> = {},
  ): Promise<LightMyRequestResponse> =>
    test.app.inject({
      method: "POST",
      url,
      headers: { "x-forwarded-for": freshIp(), ...headers },
      payload,
    });
  const lastCode = (contact: string) =>
    isEmail(contact) ? test.mail.lastCode(contact) : test.sms.lastCode(contact);

  /** Signs in with a code sent to the contact, as the app does. */
  const signIn = async (contact: string): Promise<Verified> => {
    await endCodeWaits(db.owner);
    const asked = await post("/v1/auth/code", {
      channel: isEmail(contact) ? "email" : "phone",
      value: contact,
      accept: ACCEPT,
    });
    expect(asked.statusCode, asked.body).toBe(202);
    const done = await post("/v1/auth/verify", {
      challengeToken: asked.json<{ challengeToken: string }>().challengeToken,
      code: lastCode(contact),
    });
    expect(done.statusCode, done.body).toBe(200);
    return done.json<Verified>();
  };
  /** A new account made with the contact, signed in on its first phone. */
  const signUp = async (contact: string): Promise<Tokens> => {
    const verified = await signIn(contact);
    if (!("signupToken" in verified)) throw new Error("the contact already has an account");
    counter += 1;
    const created = await post("/v1/auth/signup", {
      signupToken: verified.signupToken,
      username: `person_half_${counter}`,
      birthYear: 1998,
      avatar: "falcon",
    });
    expect(created.statusCode, created.body).toBe(201);
    return created.json<Tokens>();
  };
  /** 200 for a live sign-in, 401 for one that ended. */
  const statusOf = async (tokens: Pick<Tokens, "accessToken">) =>
    (await test.app.inject({ method: "GET", url: "/v1/me", headers: bearer(tokens) })).statusCode;
  const refreshStatus = async (tokens: Tokens) =>
    (await post("/v1/auth/refresh", { refreshToken: tokens.refreshToken })).statusCode;

  /** Changes or adds a contact from a signed-in phone, with the code sent to it. */
  const changeTo = async (tokens: Tokens, contact: string) => {
    await endCodeWaits(db.owner);
    const asked = await post(
      "/v1/me/contact/code",
      { channel: isEmail(contact) ? "email" : "phone", value: contact, lang: "ar" },
      bearer(tokens),
    );
    expect(asked.statusCode, asked.body).toBe(202);
    const done = await post(
      "/v1/me/contact/verify",
      {
        challengeToken: asked.json<{ challengeToken: string }>().challengeToken,
        code: lastCode(contact),
        lang: "ar",
      },
      { ...bearer(tokens), "idempotency-key": randomUUID() },
    );
    expect(done.statusCode, done.body).toBe(200);
    await test.deferred.idle();
  };

  /** Support sends the way back to the contact; the secret of its link. */
  const linkTo = async (player: string, contact: string): Promise<string> => {
    const sent = await test.app.inject({
      method: "POST",
      url: `/v1/admin/players/${player}/give-back-contact`,
      headers: withSession(adminCookie, { "idempotency-key": randomUUID() }),
      payload: {
        contact,
        reasonCode: "compromised",
        note: "Ticket 6121: the dates match the story.",
        lang: "en",
      },
    });
    expect(sent.statusCode, sent.body).toBe(202);
    const text = isEmail(contact)
      ? test.mail.to(contact).at(-1)?.text
      : test.sms.sent.filter((sms) => sms.to === contact).at(-1)?.text;
    return /#token=([A-Za-z0-9_-]{43})/.exec(text ?? "")?.[1] ?? "";
  };
  const view = (token: string, ip = freshIp()) =>
    post("/v1/account-back/view", { token }, { "x-forwarded-for": ip });
  const confirm = (token: string, lang = "en", ip = freshIp()) =>
    post("/v1/account-back/confirm", { token, lang }, { "x-forwarded-for": ip });

  const contactsOf = async (player: string) =>
    (
      await owner<{ phone: string | null; email: string | null }>(
        "SELECT phone_e164 AS phone, email FROM player_contact WHERE player_id = $1",
        [player],
      )
    )[0];
  const messagesTo = (contact: string) =>
    isEmail(contact)
      ? test.mail.to(contact).map((mail) => mail.text)
      : test.sms.sent.filter((sms) => sms.to === contact).map((sms) => sms.text);

  /** An account whose phone number was replaced, with the link for the first one. */
  const opened = async () => {
    const [first, present] = [newPhone(), newPhone()];
    const tokens = await signUp(first);
    await changeTo(tokens, present);
    const token = await linkTo(tokens.player.id, first);
    return { player: tokens.player.id, tokens, first, present, token };
  };

  it("gives the account back to its first owner after both contacts were replaced from another phone", async () => {
    const [first, phone, email] = [newPhone(), newPhone(), newEmail()];
    const mine = await signUp(first);
    const player = mine.player.id;
    const theirs = (await signIn(first)) as Tokens;
    await changeTo(theirs, phone);
    await changeTo(theirs, email);
    expect(await contactsOf(player)).toEqual({ phone, email });

    const token = await linkTo(player, first);
    const shown = await view(token);
    expect(shown.statusCode, shown.body).toBe(200);
    expect(shown.json()).toEqual({ state: "open", channel: "phone", contact: masked(first) });
    // Nothing moved yet: the page only shows what its button would do.
    expect(await contactsOf(player)).toEqual({ phone, email });
    expect(await statusOf(theirs)).toBe(200);

    lines = [];
    const done = await confirm(token);
    expect([done.statusCode, done.body]).toEqual([204, ""]);
    await test.deferred.idle();
    expect(await contactsOf(player)).toEqual({ phone: first, email: null });
    for (const ended of [mine, theirs]) {
      expect(await statusOf(ended)).toBe(401);
      expect(await refreshStatus(ended)).toBe(401);
    }

    const again = (await signIn(first)) as Tokens;
    expect(again.player.id).toBe(player);
    expect(await statusOf(again)).toBe(200);
    for (const contact of [phone, email]) {
      expect(await signIn(contact), contact).toMatchObject({ isNew: true });
    }

    // Each contact that left is told once, and the log names what happened without any of them.
    for (const contact of [phone, email]) {
      const told = messagesTo(contact).filter((text) => text.includes("/en/contact"));
      expect(told, contact).toHaveLength(1);
      expect(told[0]).not.toContain(first.slice(-8));
    }
    const log = lines.join("");
    expect(log).toContain('"event":"player.contact_returned"');
    for (const secret of [token, first.slice(4), phone.slice(4), email]) {
      expect(log).not.toContain(secret);
    }
  });

  it("tells a contact that stays, in the page's language, and still answers when a message fails", async () => {
    const [first, present, email] = [newPhone(), newPhone(), newEmail()];
    const tokens = await signUp(first);
    const player = tokens.player.id;
    await owner("UPDATE player_contact SET email = $2 WHERE player_id = $1", [player, email]);
    await changeTo(tokens, present);
    const token = await linkTo(player, first);

    test.sms.next = { kind: "refused", reason: "1110" };
    expect((await confirm(token, "ar")).statusCode).toBe(204);
    await test.deferred.idle();
    expect(await contactsOf(player)).toEqual({ phone: first, email });
    const notice = test.mail.to(email).at(-1);
    expect(notice?.text).toContain("/ar/contact");
    expect(notice?.text).not.toContain(first.slice(-8));
    const failed = lines.map((line) => JSON.parse(line) as Row);
    expect(failed).toContainEqual(
      expect.objectContaining({ event: "player.notice_failed", channel: "phone" }),
    );
  });

  it("answers a second press like the first and sends nothing more", async () => {
    const { player, first, present, token } = await opened();
    expect((await confirm(token)).statusCode).toBe(204);
    await test.deferred.idle();
    const sent = messagesTo(present).length;
    expect((await confirm(token)).statusCode).toBe(204);
    await test.deferred.idle();
    expect(messagesTo(present)).toHaveLength(sent);
    expect((await contactsOf(player))?.phone).toBe(first);
    expect((await view(token)).json()).toEqual({ state: "done", channel: "phone", contact: null });
  });

  it("says that another account uses the contact, and works once that account is gone", async () => {
    const { player, first, present, tokens, token } = await opened();
    const other = await signUp(first);
    expect((await view(token)).json()).toEqual({
      state: "taken",
      channel: "phone",
      contact: masked(first),
    });
    const refused = await confirm(token);
    expect([refused.statusCode, refused.json().code]).toEqual([409, "contact_in_use"]);
    expect((await contactsOf(player))?.phone).toBe(present);
    expect(await statusOf(tokens)).toBe(200);

    await owner("DELETE FROM player_contact WHERE player_id = $1", [other.player.id]);
    expect((await confirm(token)).statusCode).toBe(204);
    expect((await contactsOf(player))?.phone).toBe(first);
  });

  it("lets the contact ask for a code at once, whatever was counted for it before", async () => {
    const { player, first, token } = await opened();
    const contactKey = keys.contactThrottleKey(first);
    await addAttempts(db.owner, { bucket: BUCKETS.playerCodeContact, key: contactKey }, 5);
    await addAttempts(db.owner, { bucket: BUCKETS.playerFailContact, key: contactKey }, 10);
    const ask = () => post("/v1/auth/code", { channel: "phone", value: first, accept: ACCEPT });
    expect((await ask()).statusCode).toBe(429);
    expect((await confirm(token)).statusCode).toBe(204);
    const asked = await ask();
    expect(asked.statusCode, asked.body).toBe(202);
    const done = await post("/v1/auth/verify", {
      challengeToken: asked.json<{ challengeToken: string }>().challengeToken,
      code: test.sms.lastCode(first),
    });
    expect(done.json<Tokens>().player.id).toBe(player);
  });

  it("opens nothing for an unknown or closed link and counts it for the address; an own link still opens", async () => {
    const { player, first, token } = await opened();
    const ip = freshIp();
    const window = addressWindow(keys, BUCKETS.accountBackAddress, ip);
    const unknown = randomBytes(32).toString("base64url");
    const presses = [() => view(unknown, ip), () => confirm(unknown, "en", ip)];
    for (const press of presses) {
      const answer = await press();
      expect([answer.statusCode, answer.json().code]).toEqual([410, "account_link_invalid"]);
    }
    const replaced = token;
    const next = await linkTo(player, first);
    expect((await view(replaced, ip)).statusCode).toBe(410);
    expect(await countAttempts(db.owner, window)).toBe(3);

    await addAttempts(db.owner, window, PERSONAL_LINKS_PER_ADDRESS.max);
    for (const press of presses) {
      const held = await press();
      expect([held.statusCode, held.json().code]).toEqual([429, "too_many_attempts"]);
      expect(Number(held.headers["retry-after"])).toBeGreaterThan(0);
    }
    expect((await view(next, ip)).statusCode).toBe(200);
    expect((await confirm(next, "en", ip)).statusCode).toBe(204);
  });

  it("is over after 24 hours", async () => {
    const { player, present, token } = await opened();
    await owner(
      "UPDATE player_contact_return SET expires_at = now() - interval '1 second' WHERE player_id = $1",
      [player],
    );
    expect((await view(token)).statusCode).toBe(410);
    expect((await confirm(token)).statusCode).toBe(410);
    expect((await contactsOf(player))?.phone).toBe(present);
  });

  it("never lets an answer be kept, and refuses what is no link", async () => {
    const { token } = await opened();
    const unknown = randomBytes(32).toString("base64url");
    const answers = [
      await view(token),
      await view(unknown),
      await confirm(unknown),
      await confirm(token),
      await view(`${token}x`),
      await confirm(token, "fr"),
      await post("/v1/account-back/view", { token, more: true }),
    ];
    expect(answers.map((answer) => answer.statusCode)).toEqual([200, 410, 410, 204, 400, 400, 400]);
    for (const answer of answers) {
      expect(answer.headers["cache-control"]).toBe("no-store");
    }
  });

  it("keeps only the hash of the link's secret", async () => {
    const { player, token } = await opened();
    const [row] = await owner<{ kept: string; hashed: boolean }>(
      `SELECT to_jsonb(r)::text AS kept, r.token_hash = $2 AS hashed
       FROM player_contact_return r WHERE r.player_id = $1`,
      [player, sha(token)],
    );
    expect(row?.hashed).toBe(true);
    expect(row?.kept).not.toContain(token);
  });
});
