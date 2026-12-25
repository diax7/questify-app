import { createHash, randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RequestContext } from "#src/db/context";
import { pushFixture, sqlstate, type PushFixture } from "#test/support/push";
import { TEST_DATABASE_URL } from "#test/support/test-db";

type Method = "phone" | "email";
type Contacts = { phone: string | null; email: string | null };
type Opened = { outcome: string; action_id: string | null };
type Confirmed = {
  outcome: string;
  channel: string | null;
  contact: string | null;
  others: string[] | null;
};
type Call = Readonly<{ context: RequestContext; sql: string; values: unknown[] }>;

const NOTE = "Ticket 5120: the dates match what the person told.";
const NOTHING = { channel: null, contact: null, others: null };

/** Stands in for the server's keyed mark of a contact. */
const mark = (contact: string) => createHash("sha256").update(`mark:${contact}`).digest();
const methodOf = (contact: string): Method => (contact.startsWith("+") ? "phone" : "email");
const masked = (phone: string) => `${phone.slice(0, 5)}•••••${phone.slice(-2)}`;

const confirmCall = (token: Buffer): Call => ({
  context: {},
  sql: "SELECT * FROM contact_return_confirm($1, $2)",
  values: [token, randomUUID()],
});
const rotateCall = (refresh: Buffer, access: Buffer, next = randomBytes(32)): Call => ({
  context: {},
  sql: "SELECT outcome FROM rotate_player_refresh($1, $2, $3)",
  values: [refresh, access, next],
});
const signInCall = (live: { token: Buffer; code: Buffer }, access: Buffer): Call => ({
  context: {},
  sql: `SELECT outcome, player_id
        FROM sign_in_player($1, $2, $3, $4, $5, $6, sha256('not the fixed code'::bytea))`,
  values: [live.token, live.code, access, randomBytes(32), randomUUID(), randomBytes(32)],
});

/**
 * Giving a player back an earlier contact (ADR-859, migration 0243). Support opens the way for a contact the account
 * once held; the link sent to it is the person's. Nothing changes before the link is used; then every sign-in ends, and
 * whatever runs beside it has either finished before or finds nothing left to use.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("giving a contact back (database)", () => {
  let f: PushFixture;
  let adminId = "";
  let admin: RequestContext = {};
  let counter = 0;

  beforeAll(async () => {
    f = await pushFixture();
    adminId = await newAdmin("way-back@questify.test");
    admin = { isAdmin: true, staffUserId: adminId };
  });
  afterAll(async () => {
    await f.close();
  });

  async function newAdmin(email: string, status = "active", role = "admin"): Promise<string> {
    const [row] = await f.owner<{ id: string }>(
      `INSERT INTO staff_user (email, password_hash, platform_role, status)
       VALUES ($1, 'h', $3, $2) RETURNING id`,
      [email, status, role],
    );
    return row?.id ?? "";
  }

  const newPhone = () => {
    counter += 1;
    return `+9665${String(40_000_000 + counter).slice(-8)}`;
  };
  const newEmail = () => {
    counter += 1;
    return `back${counter}@example.test`;
  };

  /** A player with these contacts, which the account's marks know. */
  const player = async (contacts: Partial<Contacts>): Promise<string> => {
    counter += 1;
    const [made] = await f.owner<{ id: string }>(
      "INSERT INTO player (username) VALUES ($1) RETURNING id",
      [`way_back_${counter}`],
    );
    const id = made?.id ?? "";
    await f.owner("INSERT INTO player_contact (player_id, phone_e164, email) VALUES ($1, $2, $3)", [
      id,
      contacts.phone ?? null,
      contacts.email ?? null,
    ]);
    await knows(id, contacts.phone);
    await knows(id, contacts.email);
    return id;
  };
  const knows = async (who: string, contact: string | null | undefined) => {
    if (contact !== null && contact !== undefined) {
      await f.owner(
        "INSERT INTO player_fingerprint (player_id, fingerprint) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        [who, mark(contact)],
      );
    }
  };
  /** The account's contact became `to` some time ago, as a confirmed change leaves it: contact, mark and entry. */
  const changed = async (who: string, to: string, ago = "1 day") => {
    const method = methodOf(to);
    await f.owner(
      `UPDATE player_contact SET ${method === "phone" ? "phone_e164" : "email"} = $2 WHERE player_id = $1`,
      [who, to],
    );
    await knows(who, to);
    await f.owner(
      `INSERT INTO audit_log (at, actor_type, action, target_type, target_id, after)
       VALUES (now() - $2::interval, 'system', 'player.contact_change', 'player', $1,
               jsonb_build_object('channel', $3::text, 'kind', 'replaced'))`,
      [who, ago, method],
    );
  };
  const contactsOf = async (who: string) =>
    (
      await f.owner<Contacts>(
        "SELECT phone_e164 AS phone, email FROM player_contact WHERE player_id = $1",
        [who],
      )
    )[0];

  const openCall = (who: string, contact: string, token: Buffer, reason = "compromised"): Call => ({
    context: admin,
    sql: "SELECT * FROM admin_contact_return_open($1, $2, $3, $4, $5, $6, $7, $8)",
    values: [who, methodOf(contact), contact, mark(contact), token, reason, NOTE, randomUUID()],
  });
  const one = async <T extends Record<string, unknown>>(call: Call) =>
    (await f.run<T>(call.context, call.sql, call.values))[0];

  const open = async (who: string, contact: string) => {
    const token = randomBytes(32);
    const row = await one<Opened>(openCall(who, contact, token));
    return { token, outcome: row?.outcome, actionId: row?.action_id ?? null };
  };
  const unsent = (actionId: string | null) =>
    f.run(admin, "SELECT admin_contact_return_unsent($1, $2)", [actionId, randomUUID()]);
  const view = async (token: Buffer) =>
    (await f.run({}, "SELECT * FROM contact_return_view($1)", [token]))[0];
  const confirm = (token: Buffer) => one<Confirmed>(confirmCall(token));

  /** An account whose phone number was replaced yesterday, with the way back to the first one open. */
  const opened = async () => {
    const first = newPhone();
    const present = newPhone();
    const who = await player({ phone: first });
    await changed(who, present);
    const way = await open(who, first);
    expect(way.outcome).toBe("opened");
    return { who, first, present, token: way.token, actionId: way.actionId };
  };

  const entries = (who: string, action: string) =>
    f.owner<{ actor_type: string; actor_id: string | null; after: unknown }>(
      "SELECT actor_type, actor_id, after FROM audit_log WHERE target_id = $1 AND action = $2 ORDER BY id",
      [who, action],
    );
  const triesOf = async (who: string) =>
    (await entries(who, "player.give_back_contact")).map((entry) => entry.after);
  const waysOf = (who: string) => f.count("player_contact_return WHERE player_id = $1", [who]);
  const actionsOf = (who: string) =>
    f.count("player_admin_action WHERE player_id = $1 AND kind = 'give_back_contact'", [who]);

  /** What each refusal looks like: no way, no action, and the try on the record. */
  const expectRefused = async (who: string, contact: string, outcome: string) => {
    const ways = await waysOf(who);
    expect(await open(who, contact)).toMatchObject({ outcome, actionId: null });
    expect((await triesOf(who)).at(-1)).toEqual({
      outcome,
      channel: methodOf(contact),
      reasonCode: "compromised",
    });
    expect([await waysOf(who), await actionsOf(who)]).toEqual([ways, 0]);
  };

  const ownerOf = async (session: Buffer) =>
    (
      await f.run<{ owner: string | null }>({}, "SELECT player_session_owner($1) AS owner", [
        session,
      ])
    )[0]?.owner ?? null;
  const rotate = async (refresh: Buffer) =>
    (await one<{ outcome: string }>(rotateCall(refresh, randomBytes(32))))?.outcome;

  const resetCall = (who: string): Call => ({
    context: admin,
    sql: "SELECT ended FROM admin_reset_player_sign_in($1, 'compromised', $2, $3)",
    values: [who, NOTE, randomUUID()],
  });
  /** A live sign-in code for a contact, as start_player_challenge leaves it. */
  const liveCode = async (contact: string) => {
    const [token, code] = [randomBytes(32), randomBytes(32)];
    await f.owner(
      `INSERT INTO player_login_challenge (id, token_hash, channel, contact, contact_key, code_hash, expires_at,
                                           terms_version, privacy_version, contact_fp)
       VALUES ($1, $2, $3, $4, $5, $6, now() + interval '5 minutes', '1.0', '1.0', $7)`,
      [randomUUID(), token, methodOf(contact), contact, randomBytes(32), code, mark(contact)],
    );
    return { token, code };
  };
  /** A code asked for by a signed-in player to change a contact, ready to be confirmed. */
  const changeCall = async (who: string, contact: string): Promise<Call> => {
    const [token, code] = [randomBytes(32), randomBytes(32)];
    await f.run({ playerId: who }, "SELECT start_contact_change($1, $2, $3, $4, $5, $6)", [
      randomUUID(),
      token,
      methodOf(contact),
      contact,
      code,
      mark(contact),
    ]);
    return {
      context: { playerId: who },
      sql: "SELECT outcome FROM confirm_contact_change(NULL, $1, $2, $3)",
      values: [token, code, randomUUID()],
    };
  };

  describe("support opens the way", () => {
    it("changes nothing on the account and writes one entry and one action, without the contact", async () => {
      const first = newPhone();
      const present = newPhone();
      const who = await player({ phone: first });
      await changed(who, present);
      const sign = await f.signIn(who);
      const way = await open(who, first);

      expect(way).toMatchObject({ outcome: "opened", actionId: expect.any(String) });
      expect(await contactsOf(who)).toEqual({ phone: present, email: null });
      expect(await ownerOf(sign.session)).toBe(who);
      expect(await entries(who, "player.give_back_contact")).toEqual([
        {
          actor_type: "admin",
          actor_id: adminId,
          after: {
            outcome: "opened",
            channel: "phone",
            reasonCode: "compromised",
            actionId: way.actionId,
          },
        },
      ]);
      expect(
        await f.owner(
          "SELECT player_id, admin_id, kind, reason_code, note FROM player_admin_action WHERE id = $1",
          [way.actionId],
        ),
      ).toEqual([
        {
          player_id: who,
          admin_id: adminId,
          kind: "give_back_contact",
          reason_code: "compromised",
          note: NOTE,
        },
      ]);
    });

    it("answers that the contact is on the account now, or was never on it", async () => {
      const phone = newPhone();
      const who = await player({ phone });
      await changed(who, newEmail());
      await expectRefused(who, phone, "present");
      await expectRefused(who, newPhone(), "unknown");
      await expectRefused(who, newEmail(), "unknown");
    });

    it("reaches back 90 days from the last change of that kind", async () => {
      const first = newPhone();
      const late = await player({ phone: first });
      await changed(late, newPhone(), "91 days");
      // A younger change of the other kind does not reopen it.
      await changed(late, newEmail(), "1 day");
      await expectRefused(late, first, "too_late");

      const second = newPhone();
      const inTime = await player({ phone: second });
      await changed(inTime, newPhone(), "89 days");
      expect((await open(inTime, second)).outcome).toBe("opened");
    });

    it("refuses a contact that another account uses, or that may not be used", async () => {
      const [used, marked, reviewer] = [newPhone(), newPhone(), newPhone()];
      const event = await f.newEvent();
      await f.owner(
        "INSERT INTO erased_mark (fingerprint, event_id, kind) VALUES ($1, NULL, 'banned')",
        [mark(marked)],
      );
      await f.owner(
        `INSERT INTO review_demo (organizer_id, event_id, contact, contact_key, contact_fp, created_by)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [f.ids.orgA, event, reviewer, randomBytes(32), mark(reviewer), adminId],
      );
      for (const first of [used, marked, reviewer]) {
        const who = await player({ phone: first });
        await changed(who, newPhone());
        if (first === used) {
          await player({ phone: used });
        }
        await expectRefused(who, first, "taken");
      }
      await f.owner("DELETE FROM review_demo");
    });

    it("refuses a banned account and the App Review account", async () => {
      const first = newPhone();
      const banned = await player({ phone: first });
      await changed(banned, newPhone());
      await f.run(admin, "SELECT * FROM admin_ban_player($1, 'cheating', $2, $3)", [
        banned,
        NOTE,
        randomUUID(),
      ]);
      await expectRefused(banned, first, "banned");

      const second = newPhone();
      const locked = await player({ phone: second });
      await changed(locked, newPhone());
      await f.owner("INSERT INTO review_demo_player (player_id, role) VALUES ($1, 'reviewer')", [
        locked,
      ]);
      await expectRefused(locked, second, "locked");
    });

    it("allows five tries for a player in 24 hours, and does not count one whose message never left", async () => {
      const first = newPhone();
      const who = await player({ phone: first });
      await changed(who, newPhone());
      await f.owner(
        `INSERT INTO audit_log (at, actor_type, actor_id, action, target_type, target_id, after)
         SELECT now() - interval '25 hours', 'admin', $2, 'player.give_back_contact', 'player', $1,
                '{"outcome": "unknown"}' FROM generate_series(1, 5)`,
        [who, adminId],
      );
      for (let wrong = 0; wrong < 4; wrong += 1) {
        expect((await open(who, newPhone())).outcome).toBe("unknown");
      }
      const lost = await open(who, first);
      expect(lost.outcome).toBe("opened");
      await unsent(lost.actionId);
      expect((await triesOf(who)).at(-1)).toEqual({
        outcome: "not_sent",
        channel: "phone",
        actionId: lost.actionId,
      });
      expect(await waysOf(who)).toBe(0);

      const fifth = await open(who, first);
      expect(fifth.outcome).toBe("opened");
      for (let more = 0; more < 2; more += 1) {
        expect((await open(who, first)).outcome).toBe("too_many");
      }
      expect((await triesOf(who)).at(-1)).toMatchObject({ outcome: "too_many" });
      // The way that is open stays the person's: a refused try closes nothing.
      expect(await view(fifth.token)).toMatchObject({ state: "open" });
    });

    it("closes only its own way when the message did not go", async () => {
      const { who, first, actionId } = await opened();
      const next = await open(who, first);
      await unsent(actionId);
      expect(await view(next.token)).toMatchObject({ state: "open" });
      await confirm(next.token);
      await unsent(next.actionId);
      expect(await view(next.token)).toMatchObject({ state: "done" });
      expect((await triesOf(who)).map((after) => (after as Opened).outcome)).toEqual([
        "opened",
        "opened",
      ]);
    });

    it("is for an active platform admin alone, with a known reason, for an account that exists", async () => {
      const { who, first, actionId } = await opened();
      const disabled = await newAdmin("disabled-way-back@questify.test", "disabled");
      const notAdmin = await newAdmin("member-way-back@questify.test", "active", "none");
      const seats: RequestContext[] = [
        {},
        f.team(),
        { playerId: who },
        { isAdmin: true },
        { isAdmin: true, staffUserId: disabled },
        { isAdmin: true, staffUserId: notAdmin },
        { staffUserId: adminId },
      ];
      const call = openCall(who, first, randomBytes(32));
      for (const seat of seats) {
        expect(await sqlstate(f.run(seat, call.sql, call.values))).toBe("QE403");
        expect(
          await sqlstate(
            f.run(seat, "SELECT admin_contact_return_unsent($1, $2)", [actionId, randomUUID()]),
          ),
        ).toBe("QE403");
      }
      expect(await sqlstate(f.run(admin, "SELECT * FROM player_contact_return"))).toBe("42501");
      expect(await sqlstate(one(openCall(who, first, randomBytes(32), "curious")))).toBe("PA400");
      expect(await sqlstate(one(openCall(randomUUID(), first, randomBytes(32))))).toBe("PA404");
      const gone = await player({ email: newEmail() });
      await f.erase(gone);
      expect(await sqlstate(one(openCall(gone, first, randomBytes(32))))).toBe("PA404");
    });
  });

  describe("what the link shows", () => {
    it("shows the contact masked while it is open, that another account uses it, and that it was used", async () => {
      const { first, token } = await opened();
      expect(await view(token)).toEqual({ state: "open", channel: "phone", masked: masked(first) });
      const other = await player({ phone: first });
      expect(await view(token)).toEqual({
        state: "taken",
        channel: "phone",
        masked: masked(first),
      });
      await f.erase(other);
      expect((await confirm(token))?.outcome).toBe("returned");
      expect(await view(token)).toEqual({ state: "done", channel: "phone", masked: null });

      const email = newEmail();
      const mailed = await player({ email });
      await changed(mailed, newEmail());
      expect(await view((await open(mailed, email)).token)).toEqual({
        state: "open",
        channel: "email",
        masked: "b•••@example.test",
      });
    });

    it("opens nothing for a link that is unknown, over, replaced, or closed by a reset or a ban", async () => {
      const over = await opened();
      await f.owner(
        "UPDATE player_contact_return SET expires_at = now() - interval '1 second' WHERE player_id = $1",
        [over.who],
      );
      const replaced = await opened();
      const next = await open(replaced.who, replaced.first);
      const reset = await opened();
      await f.run(admin, "SELECT * FROM admin_reset_player_sign_in($1, 'compromised', $2, $3)", [
        reset.who,
        NOTE,
        randomUUID(),
      ]);
      const banned = await opened();
      await f.run(admin, "SELECT * FROM admin_ban_player($1, 'cheating', $2, $3)", [
        banned.who,
        NOTE,
        randomUUID(),
      ]);

      for (const way of [over, replaced, reset, banned]) {
        expect(await view(way.token)).toBeUndefined();
        expect((await confirm(way.token))?.outcome).toBe("closed");
        expect((await contactsOf(way.who))?.phone).toBe(way.present);
      }
      expect(await view(randomBytes(32))).toBeUndefined();
      expect(await confirm(randomBytes(32))).toEqual({ outcome: "closed", ...NOTHING });
      expect(await view(next.token)).toMatchObject({ state: "open" });
    });
  });

  describe("the person confirms", () => {
    it("puts the phone number back, ends every sign-in and code of the account, and nobody else's", async () => {
      const { who, first, present, token, actionId } = await opened();
      const bystander = await f.playerWithPhone();
      const device = await f.phone(who);
      const second = await f.signIn(who);
      for (const contact of [first, present]) {
        await liveCode(contact);
      }
      await changeCall(who, newEmail());
      await f.deletionToken(who);

      expect(await confirm(token)).toEqual({
        outcome: "returned",
        channel: "phone",
        contact: first,
        others: [present],
      });
      expect(await contactsOf(who)).toEqual({ phone: first, email: null });
      for (const sign of [device, second]) {
        expect(await ownerOf(sign.session)).toBeNull();
        expect(await rotate(sign.refresh)).toBe("invalid");
      }
      expect(await f.count("push_device WHERE player_id = $1", [who])).toBe(0);
      expect(
        await f.count("player_login_challenge WHERE contact = ANY ($1)", [[first, present]]),
      ).toBe(0);
      expect(await f.count("player_contact_challenge WHERE player_id = $1", [who])).toBe(0);
      expect(await f.count("player_deletion_challenge WHERE player_id = $1", [who])).toBe(0);
      expect(await f.count("player WHERE id = $1 AND tokens_valid_after IS NOT NULL", [who])).toBe(
        1,
      );
      expect(await ownerOf(bystander.session)).toBe(bystander.who);
      expect(await f.count("push_device WHERE player_id = $1", [bystander.who])).toBe(1);

      // The contact leaves the used way, and the record names the kind of contact and support's action alone.
      expect(
        await f.owner(
          "SELECT contact, used_at IS NOT NULL AS used FROM player_contact_return WHERE player_id = $1",
          [who],
        ),
      ).toEqual([{ contact: null, used: true }]);
      expect((await entries(who, "player.contact_change")).at(-1)).toEqual({
        actor_type: "system",
        actor_id: null,
        after: { channel: "phone", kind: "returned", actionId },
      });

      // The account is the person's again: the number signs in to it.
      const access = randomBytes(32);
      expect(await one(signInCall(await liveCode(first), access))).toEqual({
        outcome: "signed_in",
        player_id: who,
      });
      expect(await ownerOf(access)).toBe(who);
    });

    it("takes the account's other contact off when it came in the same days, and keeps an older one", async () => {
      const [phone, email, newer, foreign] = [newPhone(), newEmail(), newPhone(), newEmail()];
      const both = await player({ phone, email });
      await changed(both, newer);
      await changed(both, foreign);
      const way = await open(both, email);
      const answer = await confirm(way.token);
      expect(answer).toMatchObject({ outcome: "returned", channel: "email", contact: email });
      expect(answer?.others?.toSorted()).toEqual([newer, foreign].toSorted());
      expect(await contactsOf(both)).toEqual({ phone: null, email });
      expect((await entries(both, "player.contact_change")).slice(-2).map((e) => e.after)).toEqual([
        { channel: "email", kind: "returned", actionId: way.actionId },
        { channel: "phone", kind: "removed", actionId: way.actionId },
      ]);
      // What a return took off was on the account too: it can be given back in turn.
      expect((await open(both, phone)).outcome).toBe("opened");

      const [first, present, older] = [newPhone(), newPhone(), newEmail()];
      const kept = await player({ phone: first });
      await changed(kept, older, "120 days");
      await changed(kept, present);
      expect(await confirm((await open(kept, first)).token)).toMatchObject({
        outcome: "returned",
        others: expect.arrayContaining([present, older]),
      });
      expect(await contactsOf(kept)).toEqual({ phone: first, email: older });
      expect((await entries(kept, "player.contact_change")).at(-1)?.after).toMatchObject({
        kind: "returned",
      });
    });

    it("counts a contact that came back as a change: giving back the other one takes it off", async () => {
      const [phone, email] = [newPhone(), newEmail()];
      const who = await player({ phone, email });
      await changed(who, newPhone());
      await changed(who, newEmail());
      expect((await confirm((await open(who, phone)).token))?.outcome).toBe("returned");
      expect(await contactsOf(who)).toEqual({ phone, email: null });
      expect(await confirm((await open(who, email)).token)).toEqual({
        outcome: "returned",
        channel: "email",
        contact: email,
        others: [phone],
      });
      expect(await contactsOf(who)).toEqual({ phone: null, email });
    });

    it("counts the 90 days from the moment support opened the way", async () => {
      const [first, present, email] = [newPhone(), newPhone(), newEmail()];
      const who = await player({ phone: first });
      await changed(who, present, "90 days 10 hours");
      await changed(who, email, "90 days 10 hours");
      expect((await open(who, first)).outcome).toBe("too_late");
      // Opened 20 hours ago, when both changes were 89 days old.
      await changed(who, present, "1 minute");
      const way = await open(who, first);
      await f.owner(
        `UPDATE player_contact_return SET created_at = now() - interval '20 hours',
                                          expires_at = now() + interval '4 hours' WHERE player_id = $1`,
        [who],
      );
      expect((await confirm(way.token))?.outcome).toBe("returned");
      expect(await contactsOf(who)).toEqual({ phone: first, email: null });
    });

    it("answers a second press that it is done, and undoes nothing the person did since", async () => {
      const { who, token } = await opened();
      expect((await confirm(token))?.outcome).toBe("returned");
      const mine = newPhone();
      await changed(who, mine, "0 seconds");
      const sign = await f.signIn(who);
      expect(await confirm(token)).toEqual({ ...NOTHING, outcome: "done", channel: "phone" });
      expect((await contactsOf(who))?.phone).toBe(mine);
      expect(await ownerOf(sign.session)).toBe(who);
    });

    it("keeps the way open and the account untouched while another account uses the contact", async () => {
      const { who, first, present, token } = await opened();
      const sign = await f.signIn(who);
      const other = await player({ phone: first });
      expect(await confirm(token)).toEqual({ ...NOTHING, outcome: "taken", channel: "phone" });
      expect((await contactsOf(who))?.phone).toBe(present);
      expect(await ownerOf(sign.session)).toBe(who);
      await f.erase(other);
      expect((await confirm(token))?.outcome).toBe("returned");
    });
  });

  describe("beside other work on the account", () => {
    it("two presses: the second waits and answers that it is done", async () => {
      const { who, first, token } = await opened();
      const result = await f.crossed(confirmCall(token), confirmCall(token));
      expect(result.waited).toBe(true);
      expect(result.first).toMatchObject({ outcome: "returned" });
      expect(result.second).toMatchObject({ outcome: "done" });
      expect((await contactsOf(who))?.phone).toBe(first);
      const returned = (await entries(who, "player.contact_change")).filter(
        (entry) => (entry.after as { kind: string }).kind === "returned",
      );
      expect(returned).toHaveLength(1);
    });

    it("two admins at once: the second waits, and only its link opens", async () => {
      const { who, first } = await opened();
      const [older, newer] = [randomBytes(32), randomBytes(32)];
      const result = await f.crossed(openCall(who, first, older), openCall(who, first, newer));
      expect(result.waited).toBe(true);
      expect([result.first, result.second]).toEqual([
        { outcome: "opened", action_id: expect.any(String) },
        { outcome: "opened", action_id: expect.any(String) },
      ]);
      expect(await view(older)).toBeUndefined();
      expect(await view(newer)).toMatchObject({ state: "open" });
    });

    it("a contact change being confirmed: one that came first is replaced and told, a later one finds no code", async () => {
      const early = await opened();
      const newest = newPhone();
      const before = await f.crossed(await changeCall(early.who, newest), confirmCall(early.token));
      expect(before.waited).toBe(true);
      expect(before.first).toEqual({ outcome: "changed" });
      expect(before.second).toMatchObject({ outcome: "returned", others: [newest] });
      expect(await contactsOf(early.who)).toEqual({ phone: early.first, email: null });

      const late = await opened();
      const after = await f.crossed(
        confirmCall(late.token),
        await changeCall(late.who, newEmail()),
      );
      expect(after.waited).toBe(true);
      expect(after.second).toEqual({ outcome: "expired" });
      expect(await contactsOf(late.who)).toEqual({ phone: late.first, email: null });
    });

    it("a sign-in with the other contact: ended when it came first, refused when it waited", async () => {
      const early = await opened();
      const access = randomBytes(32);
      const before = await f.crossed(
        signInCall(await liveCode(early.present), access),
        confirmCall(early.token),
      );
      expect(before.waited).toBe(true);
      expect(before.first).toEqual({ outcome: "signed_in", player_id: early.who });
      expect(before.second).toMatchObject({ outcome: "returned" });
      expect(await ownerOf(access)).toBeNull();

      const late = await opened();
      const refused = randomBytes(32);
      const after = await f.crossed(
        confirmCall(late.token),
        signInCall(await liveCode(late.present), refused),
      );
      expect(after.waited).toBe(true);
      expect(after.second).toEqual({ outcome: "expired", player_id: null });
      expect(await ownerOf(refused)).toBeNull();
    });

    it("a refresh: what it issued is ended when it came first, and refused when it waited", async () => {
      const early = await opened();
      const [access, next] = [randomBytes(32), randomBytes(32)];
      const before = await f.crossed(
        rotateCall((await f.signIn(early.who)).refresh, access, next),
        confirmCall(early.token),
      );
      expect(before.waited).toBe(true);
      expect(before.first).toEqual({ outcome: "rotated" });
      expect(await ownerOf(access)).toBeNull();
      expect(await rotate(next)).toBe("invalid");

      const late = await opened();
      const refused = randomBytes(32);
      const after = await f.crossed(
        confirmCall(late.token),
        rotateCall((await f.signIn(late.who)).refresh, refused),
      );
      expect(after.waited).toBe(true);
      expect(after.second).toEqual({ outcome: "invalid" });
      expect(await ownerOf(refused)).toBeNull();
    });

    it("an erasure: one that came first closes the link, one that waited finds its code gone", async () => {
      const eraseCall = async (who: string): Promise<Call> => ({
        context: { playerId: who },
        sql: "SELECT outcome FROM erase_player($1, true, $2)",
        values: [await f.deletionToken(who), randomUUID()],
      });
      const early = await opened();
      const before = await f.crossed(await eraseCall(early.who), confirmCall(early.token));
      expect(before.waited).toBe(true);
      expect(before.first).toEqual({ outcome: "erased" });
      expect(before.second).toMatchObject({ outcome: "closed" });
      expect(await contactsOf(early.who)).toBeUndefined();

      const late = await opened();
      const after = await f.crossed(confirmCall(late.token), await eraseCall(late.who));
      expect(after.waited).toBe(true);
      expect(after.second).toEqual({ outcome: "expired" });
      expect(await contactsOf(late.who)).toEqual({ phone: late.first, email: null });
    });

    it("a sign-in reset: one that came first closes the link, one that waited ends nothing more", async () => {
      const early = await opened();
      const before = await f.crossed(resetCall(early.who), confirmCall(early.token));
      expect(before.waited).toBe(true);
      expect(before.second).toMatchObject({ outcome: "closed" });
      expect((await contactsOf(early.who))?.phone).toBe(early.present);

      const late = await opened();
      await f.signIn(late.who);
      const after = await f.crossed(confirmCall(late.token), resetCall(late.who));
      expect(after.waited).toBe(true);
      expect(after.second).toEqual({ ended: 0 });
      expect((await contactsOf(late.who))?.phone).toBe(late.first);
    });

    it("a new account with the contact: it keeps it when it came first, and is refused when it waited", async () => {
      /** A sign-up whose contact was proven, waiting for its name. */
      const signUpCall = async (contact: string): Promise<Call> => {
        const { token } = await liveCode(contact);
        const signup = randomBytes(32);
        await f.owner(
          `UPDATE player_login_challenge SET signup_hash = $2, signup_expires_at = now() + interval '15 minutes'
           WHERE token_hash = $1`,
          [token, signup],
        );
        counter += 1;
        return {
          context: {},
          sql: "SELECT outcome FROM create_player($1, $2, 1990, 'falcon', $3, $4, $5)",
          values: [signup, `new_here_${counter}`, randomBytes(32), randomBytes(32), randomUUID()],
        };
      };
      const early = await opened();
      const sign = await f.signIn(early.who);
      const before = await f.crossed(await signUpCall(early.first), confirmCall(early.token));
      expect(before.waited).toBe(true);
      expect(before.first).toEqual({ outcome: "created" });
      expect(before.second).toMatchObject({ outcome: "taken" });
      // Nothing of the refused return stays: the account keeps its contact and its sign-ins, and the way stays open.
      expect((await contactsOf(early.who))?.phone).toBe(early.present);
      expect(await ownerOf(sign.session)).toBe(early.who);
      expect(await view(early.token)).toMatchObject({ state: "taken" });

      const late = await opened();
      const after = await f.crossed(confirmCall(late.token), await signUpCall(late.first));
      expect(after.waited).toBe(true);
      expect(after.second).toEqual({ outcome: "expired" });
      expect((await contactsOf(late.who))?.phone).toBe(late.first);
    });
  });

  describe("what is kept of it", () => {
    it("leaves with the account when it is erased", async () => {
      const { who } = await opened();
      expect(await f.erase(who)).toBe("erased");
      expect([await waysOf(who), await actionsOf(who)]).toEqual([0, 0]);
    });

    it("is swept once its 24 hours are over, used or not, and never before", async () => {
      const [live, over, used] = [await opened(), await opened(), await opened()];
      await confirm(used.token);
      await f.owner(
        "UPDATE player_contact_return SET expires_at = now() - interval '1 second' WHERE player_id = ANY ($1)",
        [[over.who, used.who]],
      );
      await f.run({}, "SELECT sweep_player_sign_in()");
      expect([await waysOf(live.who), await waysOf(over.who), await waysOf(used.who)]).toEqual([
        1, 0, 0,
      ]);
    });

    it("is listed in the export of the account's data once it is used or over, not while it is open", async () => {
      const listed = async (who: string) => {
        const [row] = await f.owner<{ kinds: string[] }>(
          `SELECT ARRAY(SELECT a ->> 'kind' FROM jsonb_array_elements(data_export_support($1) -> 'questifyActions') a)
                  AS kinds`,
          [who],
        );
        return row?.kinds;
      };
      const used = await opened();
      const over = await opened();
      expect([await listed(used.who), await listed(over.who)]).toEqual([[], []]);
      await confirm(used.token);
      await f.owner(
        "UPDATE player_contact_return SET expires_at = now() - interval '1 second' WHERE player_id = $1",
        [over.who],
      );
      expect([await listed(used.who), await listed(over.who)]).toEqual([
        ["give_back_contact"],
        ["give_back_contact"],
      ]);
    });
  });
});
