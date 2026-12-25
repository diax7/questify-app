import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loggerOptions } from "#src/app";
import { createAuthKeys } from "#src/auth/keys";
import { BUCKETS } from "#src/auth/throttle";
import { countAttempts } from "#test/support/attempts";
import {
  DASHBOARD_ORIGIN,
  createStaff,
  signInFully,
  startApp,
  testConfig,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { SEND_BUDGET_USED_SQL, withSendBudgetCap } from "#test/support/send-budget";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

type Row = Record<string, unknown>;

const NOTE = "Ticket 6120: the person named the number and the dates.";
const REASON = { reasonCode: "compromised", note: NOTE };
const isEmail = (contact: string) => contact.includes("@");

/** The link's secret in a message, or nothing. */
const tokenIn = (text: string | undefined): string | undefined =>
  /\/account-back#token=([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(text ?? "")?.[1];

/**
 * Support's half of giving an earlier contact back (ADR-859) over HTTP: the link goes to the contact the person names
 * and nowhere else, the account does not change, and every answer says why nothing was sent.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("giving a contact back: support's half", () => {
  let db: TestDatabase;
  let test: TestApp;
  let adminId: string;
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
    adminId = await createStaff(db.owner, { email: "support@questify.test", admin: true });
    adminCookie = await signInFully(test, "support@questify.test");
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });
  beforeEach(async () => {
    lines = [];
    test.sms.next = { kind: "sent" };
    test.mail.failing = false;
    await owner("DELETE FROM auth_throttle WHERE bucket = $1", [BUCKETS.consolePlayerChange]);
  });

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const newPhone = () => {
    counter += 1;
    return `+9665${String(50_000_000 + counter).slice(-8)}`;
  };
  const newEmail = () => {
    counter += 1;
    return `earlier${counter}@example.test`;
  };

  const knows = (player: string, contact: string) =>
    owner(
      "INSERT INTO player_fingerprint (player_id, fingerprint) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [player, keys.deletionFingerprint(contact)],
    );
  const newPlayer = async (contact: string): Promise<string> => {
    counter += 1;
    const [made] = await owner<{ id: string }>(
      "INSERT INTO player (username) VALUES ($1) RETURNING id",
      [`support_half_${counter}`],
    );
    const id = made?.id ?? "";
    await owner("INSERT INTO player_contact (player_id, phone_e164, email) VALUES ($1, $2, $3)", [
      id,
      isEmail(contact) ? null : contact,
      isEmail(contact) ? contact : null,
    ]);
    await knows(id, contact);
    return id;
  };
  /** The account's contact became `to`, `ago` days ago, as a confirmed change leaves it. */
  const changed = async (player: string, to: string, ago = 1) => {
    await owner(
      `UPDATE player_contact SET ${isEmail(to) ? "email" : "phone_e164"} = $2 WHERE player_id = $1`,
      [player, to],
    );
    await knows(player, to);
    await owner(
      `INSERT INTO audit_log (at, actor_type, action, target_type, target_id, after)
       VALUES (now() - make_interval(days => $2), 'system', 'player.contact_change', 'player', $1,
               jsonb_build_object('channel', $3::text, 'kind', 'replaced'))`,
      [player, ago, isEmail(to) ? "email" : "phone"],
    );
  };
  /** An account whose first contact was replaced yesterday by another of its kind. */
  const moved = async (first = newPhone()) => {
    const present = isEmail(first) ? newEmail() : newPhone();
    const player = await newPlayer(first);
    await changed(player, present);
    return { player, first, present };
  };

  const giveBack = (
    player: string,
    payload: object,
    options: Readonly<{ key?: string; cookie?: string }> = {},
  ) =>
    test.app.inject({
      method: "POST",
      url: `/v1/admin/players/${player}/give-back-contact`,
      headers: withSession(options.cookie ?? adminCookie, {
        "idempotency-key": options.key ?? randomUUID(),
      }),
      payload: { ...REASON, lang: "ar", ...payload },
    });
  const textsTo = (phone: string) => test.sms.sent.filter((sms) => sms.to === phone);
  const triesOf = async (player: string) =>
    (
      await owner<{ outcome: string }>(
        `SELECT after ->> 'outcome' AS outcome FROM audit_log
         WHERE target_id = $1 AND action = 'player.give_back_contact' ORDER BY id`,
        [player],
      )
    ).map((row) => row.outcome);
  const waysOf = (player: string) =>
    owner("SELECT 1 FROM player_contact_return WHERE player_id = $1", [player]);
  /** The text messages counted against the platform's day. */
  const usedToday = async () =>
    (await owner<{ n: number }>(SEND_BUDGET_USED_SQL, ["phone"]))[0]?.n ?? -1;
  const logged = (event: string) =>
    lines.map((line) => JSON.parse(line) as Row).filter((line) => line["event"] === event);

  it("texts the link to the number, typed any way, and answers the action's id alone", async () => {
    const { player, first, present } = await moved();
    const before = test.sms.sent.length;
    const sent = await giveBack(player, { contact: ` 0${first.slice(4, 6)} ${first.slice(6)} ` });
    expect(sent.statusCode, sent.body).toBe(202);
    expect(sent.json()).toEqual({ actionId: expect.any(String) });

    expect(test.sms.sent.length).toBe(before + 1);
    const text = textsTo(first).at(-1)?.text;
    const token = tokenIn(text) ?? "";
    expect(token).not.toBe("");
    expect(text).toContain(`\n${DASHBOARD_ORIGIN}/ar/account-back#token=${token}`);
    expect(text).toContain("24");

    // The account stays as it is, and the secret and the contact are in no answer, log line or record.
    expect(
      await owner("SELECT phone_e164 FROM player_contact WHERE player_id = $1", [player]),
    ).toEqual([{ phone_e164: present }]);
    expect(logged("player.contact_return_sent")).toEqual([
      expect.objectContaining({ channel: "phone" }),
    ]);
    const records = await owner("SELECT after FROM audit_log WHERE target_id = $1", [player]);
    for (const place of [sent.body, lines.join(""), JSON.stringify(records)]) {
      expect(place).not.toContain(token);
      expect(place).not.toContain(first.slice(4));
      expect(place).not.toContain(NOTE);
    }
  });

  it("emails the link in the language asked, with the same link for the other language", async () => {
    const { player, first } = await moved(newEmail());
    const sent = await giveBack(player, { contact: first.toUpperCase(), lang: "en" });
    expect(sent.statusCode, sent.body).toBe(202);
    const mail = test.mail.to(first).at(-1);
    // Both languages stand in every email, the one asked for first.
    expect(mail?.subject).toMatch(/^Get your Questify account back \| /);
    const token = tokenIn(mail?.text) ?? "";
    expect(mail?.text).toContain(`${DASHBOARD_ORIGIN}/en/account-back#token=${token}`);
    expect(mail?.html).toContain(`${DASHBOARD_ORIGIN}/ar/account-back#token=${token}`);
    expect(logged("player.contact_return_sent")).toEqual([
      expect.objectContaining({ channel: "email" }),
    ]);
  });

  it("says why nothing was sent, with the try on the record", async () => {
    const cases: Array<[string, number, string, () => Promise<[string, string]>]> = [
      [
        "contact_present",
        409,
        "present",
        async () => {
          const { player, present } = await moved();
          return [player, present];
        },
      ],
      ["contact_not_known", 409, "unknown", async () => [(await moved()).player, newPhone()]],
      [
        "contact_change_too_old",
        409,
        "too_late",
        async () => {
          const first = newPhone();
          const player = await newPlayer(first);
          await changed(player, newPhone(), 120);
          return [player, first];
        },
      ],
      [
        "contact_used_elsewhere",
        409,
        "taken",
        async () => {
          const { player, first } = await moved();
          await newPlayer(first);
          return [player, first];
        },
      ],
      [
        "account_is_banned",
        409,
        "banned",
        async () => {
          const { player, first } = await moved();
          await owner("UPDATE player SET status = 'banned' WHERE id = $1", [player]);
          return [player, first];
        },
      ],
      [
        "contact_locked",
        409,
        "locked",
        async () => {
          const { player, first } = await moved();
          await owner("INSERT INTO review_demo_player (player_id, role) VALUES ($1, 'reviewer')", [
            player,
          ]);
          return [player, first];
        },
      ],
    ];
    const sent = test.sms.sent.length;
    const used = await usedToday();
    for (const [code, status, outcome, given] of cases) {
      const [player, contact] = await given();
      const refused = await giveBack(player, { contact });
      expect(refused.statusCode, code).toBe(status);
      expect(refused.json().code).toBe(code);
      expect(await triesOf(player), code).toEqual([outcome]);
      expect(await waysOf(player), code).toEqual([]);
    }
    // Nothing went out, and none of them used up one of the day's messages.
    expect(test.sms.sent.length).toBe(sent);
    expect(await usedToday()).toBe(used);
  });

  it("allows five tries for a player in a day", async () => {
    const { player, first } = await moved();
    for (let wrong = 0; wrong < 5; wrong += 1) {
      expect((await giveBack(player, { contact: newPhone() })).json().code).toBe(
        "contact_not_known",
      );
    }
    const sixth = await giveBack(player, { contact: first });
    expect(sixth.statusCode).toBe(429);
    expect(sixth.json().code).toBe("too_many_contact_returns");
    expect(textsTo(first)).toEqual([]);
    expect(await triesOf(player)).toEqual([...Array<string>(5).fill("unknown"), "too_many"]);
  });

  it("closes the way again and does not count the try when the message did not go", async () => {
    const texted = await moved();
    test.sms.next = { kind: "refused", reason: "1110" };
    const refused = await giveBack(texted.player, { contact: texted.first });
    expect(refused.statusCode).toBe(503);
    expect(refused.json().code).toBe("link_not_sent");
    expect(await triesOf(texted.player)).toEqual(["opened", "not_sent"]);
    expect(await waysOf(texted.player)).toEqual([]);
    expect(logged("player.sms_refused")).toHaveLength(1);

    const mailed = await moved(newEmail());
    test.mail.failing = true;
    expect((await giveBack(mailed.player, { contact: mailed.first })).statusCode).toBe(503);
    expect(await waysOf(mailed.player)).toEqual([]);

    // An unknown answer of the gateway may still arrive, so its link stays good.
    test.sms.next = { kind: "unknown", reason: "timeout" };
    expect((await giveBack(texted.player, { contact: texted.first })).statusCode).toBe(202);
    expect(await waysOf(texted.player)).toHaveLength(1);
  });

  it("opens nothing when the day's messages of the platform are used up", async () => {
    const { player, first } = await moved();
    await withSendBudgetCap(owner, "phone", 0, async () => {
      const spent = await giveBack(player, { contact: first });
      expect(spent.statusCode).toBe(503);
      expect(spent.json().code).toBe("link_not_sent");
    });
    expect(await triesOf(player)).toEqual([]);
    expect(await waysOf(player)).toEqual([]);
  });

  it("sends one message for one Idempotency-Key", async () => {
    const { player, first } = await moved();
    const key = randomUUID();
    const one = await giveBack(player, { contact: first }, { key });
    const again = await giveBack(player, { contact: first }, { key });
    expect([one.statusCode, again.statusCode]).toEqual([202, 202]);
    expect(again.json()).toEqual(one.json());
    expect(again.headers["idempotent-replayed"]).toBe("true");
    expect(textsTo(first)).toHaveLength(1);
    expect(await triesOf(player)).toEqual(["opened"]);
  });

  it("refuses what is no contact, an unknown reason and an unknown player, and counts in the admin's hour", async () => {
    const { player, first } = await moved();
    for (const contact of ["12345", "someone at example", "@", "+4915112345678"]) {
      const refused = await giveBack(player, { contact });
      expect(refused.statusCode, contact).toBe(400);
    }
    const reason = await giveBack(player, { contact: first, reasonCode: "curious" });
    expect([reason.statusCode, reason.json().code]).toEqual([400, "invalid_player_action"]);
    const short = await giveBack(player, { contact: first, note: "short" });
    expect([short.statusCode, short.json().code]).toEqual([400, "invalid_player_action"]);
    expect((await giveBack(player, { contact: first, extra: true })).statusCode).toBe(400);
    expect(await triesOf(player)).toEqual([]);

    expect((await giveBack(randomUUID(), { contact: first })).statusCode).toBe(404);
    expect((await giveBack(player, { contact: first })).statusCode).toBe(202);
    const window = {
      bucket: BUCKETS.consolePlayerChange,
      key: keys.userKey(`${BUCKETS.consolePlayerChange}:${adminId}`),
    };
    expect(await countAttempts(db.owner, window)).toBe(2);
  });
});
