import type { LightMyRequestResponse } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loggerOptions } from "#src/app";
import { createAuthKeys } from "#src/auth/keys";
import { BUCKETS } from "#src/auth/throttle";
import {
  DASHBOARD_ORIGIN,
  PASSWORD,
  browserHeaders,
  createStaff,
  postCode,
  postPassword,
  sessionCookieOf,
  signInFully,
  startApp,
  testConfig,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

const keys = createAuthKeys(testConfig().auth.secret);
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

type Person = Readonly<{ id: string; email: string; cookie: string }>;

/** A refusal's status and code. */
const answer = (response: LightMyRequestResponse) => [
  response.statusCode,
  response.body === "" ? null : (response.json<{ code?: string }>().code ?? null),
];
const ASKED = [403, "reauth_required"];

const teamPage = (org: string, language: "ar" | "en") =>
  `${DASHBOARD_ORIGIN}/${language}/organizers/${org}/team`;

/**
 * Who owns an organizer changes from a fresh sign-in only, and everybody it concerns is told (ADR-859, migration 0242):
 * inviting the next owner, handing over, and removing somebody who once owned the organizer.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("a change of owner", () => {
  let db: TestDatabase;
  let test: TestApp;
  const lines: string[] = [];
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    test = await startApp(db, {
      ...loggerOptions(testConfig()),
      level: "info",
      stream: { write: (line: string) => void lines.push(line) },
    });
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });

  const owner = <T extends Record<string, unknown>>(sql: string, values: unknown[] = []) =>
    db.owner.query<T>(sql, values).then((result) => result.rows);
  const newEmail = (who: string): string => {
    counter += 1;
    return `${who}${counter}@owners.test`;
  };

  const person = async (who: string): Promise<Person> => {
    const email = newEmail(who);
    const id = await createStaff(db.owner, { email });
    return { id, email, cookie: await signInFully(test, email) };
  };
  const join = (org: string, who: Person, role: "owner" | "editor") =>
    owner("INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, $3)", [
      org,
      who.id,
      role,
    ]);
  /** A new organizer with its signed-in owner and one signed-in editor. */
  const newOrganizer = async () => {
    const boss = await person("owner");
    const editor = await person("editor");
    const [row] = await owner<{ id: string }>(
      "INSERT INTO organizer (name, slug) VALUES ('Najd Events', $1) RETURNING id",
      [`owners-${counter}`],
    );
    const id = row?.id ?? "";
    await join(id, boss, "owner");
    await join(id, editor, "editor");
    return { id, boss, editor };
  };

  /** The sign-in was hours ago: still signed in, no longer fresh. */
  const grownOld = (who: Person) =>
    owner(
      `UPDATE staff_session SET created_at = now() - interval '3 hours', reauth_at = NULL
       WHERE staff_user_id = $1`,
      [who.id],
    );

  const call = (
    method: "GET" | "POST" | "DELETE",
    url: string,
    cookie: string,
    payload?: object,
    agent = CHROME,
  ): Promise<LightMyRequestResponse> =>
    test.app.inject({
      method,
      url,
      headers: withSession(cookie, {
        "user-agent": agent,
        "idempotency-key": crypto.randomUUID(),
      }),
      ...(payload === undefined ? {} : { payload }),
    });
  const publicPost = (url: string, payload: object) =>
    test.app.inject({ method: "POST", url, headers: browserHeaders(), payload });

  const inviteOwner = (org: string, who: Person, email: string) =>
    call("POST", `/v1/organizers/${org}/ownership`, who.cookie, { email, lang: "en" });
  const accept = (who: Person, token: string, agent = SAFARI) =>
    call("POST", "/v1/staff/invites/accept", who.cookie, { token }, agent);
  const remove = (org: string, by: Person, who: Person) =>
    call("DELETE", `/v1/organizers/${org}/members/${who.id}`, by.cookie);
  /** The code the dashboard asks for in place: emailed, then typed on this same session. */
  const confirmItsMe = async (who: Person): Promise<void> => {
    const asked = await call("POST", "/v1/staff/reauth/code", who.cookie, {});
    const { challengeToken } = asked.json<{ challengeToken: string }>();
    const code = test.mail.lastCode(who.email);
    const typed = await call("POST", "/v1/staff/reauth/verify", who.cookie, {
      challengeToken,
      code,
    });
    expect(typed.statusCode).toBe(200);
  };

  const tokenFor = (email: string): string =>
    /\/invite#token=([A-Za-z0-9_-]{43})/.exec(
      test.mail
        .to(email)
        .filter((mail) => mail.text.includes("/invite#token="))
        .at(-1)?.text ?? "",
    )?.[1] ?? "";
  const rolesIn = async (org: string) =>
    Object.fromEntries(
      (
        await owner<{ id: string; role: string }>(
          "SELECT staff_user_id AS id, role FROM organizer_member WHERE organizer_id = $1",
          [org],
        )
      ).map((row) => [row.id, row.role]),
    );
  const ownerInvites = (org: string) =>
    owner<{ email: string }>(
      "SELECT email FROM organizer_invite WHERE organizer_id = $1 AND role = 'owner'",
      [org],
    );
  const invitesCounted = async (org: string) =>
    (
      await owner("SELECT 1 FROM auth_throttle WHERE bucket = $1 AND key = $2", [
        BUCKETS.inviteOrganizer,
        keys.organizerKey(org),
      ])
    ).length;
  const actionsOf = async (org: string) =>
    (
      await owner<{ action: string }>(
        "SELECT action FROM audit_log WHERE organizer_id = $1 ORDER BY id",
        [org],
      )
    ).map((row) => row.action);
  /** What this address got since the test began, after the work that runs once an answer is out. */
  const mailsOf = async (email: string, words: string) => {
    await test.deferred.idle();
    return test.mail.to(email).filter((mail) => mail.subject.includes(words));
  };

  /** An organizer whose first owner has handed it to the editor. */
  const handedOver = async () => {
    const org = await newOrganizer();
    await inviteOwner(org.id, org.boss, org.editor.email);
    await accept(org.editor, tokenFor(org.editor.email));
    await test.deferred.idle();
    return { id: org.id, former: org.boss, present: org.editor };
  };

  describe("inviting the next owner", () => {
    it("asks an older sign-in for the code first: nobody is invited, told or counted", async () => {
      const org = await newOrganizer();
      const next = newEmail("next");
      await grownOld(org.boss);
      expect(answer(await inviteOwner(org.id, org.boss, next))).toEqual(ASKED);
      expect(await ownerInvites(org.id)).toEqual([]);
      expect(await invitesCounted(org.id)).toBe(0);
      expect(await actionsOf(org.id)).toEqual([]);
      await test.deferred.idle();
      expect(test.mail.to(next)).toEqual([]);
      expect(await mailsOf(org.boss.email, "A new owner was invited")).toEqual([]);

      await confirmItsMe(org.boss);
      expect((await inviteOwner(org.id, org.boss, next)).statusCode).toBe(201);
      expect(await ownerInvites(org.id)).toEqual([{ email: next }]);
      expect(await invitesCounted(org.id)).toBe(1);
      expect(await actionsOf(org.id)).toEqual(["organizer.owner.invite"]);
    });

    it("tells the present owner once: whom, when, from which browser, and where to stop it", async () => {
      const org = await newOrganizer();
      const next = newEmail("next");
      expect((await inviteOwner(org.id, org.boss, next)).statusCode).toBe(201);
      const mails = await mailsOf(org.boss.email, "A new owner was invited to your organizer");
      expect(mails).toHaveLength(1);
      const { text = "", html = "" } = mails[0] ?? {};
      expect(mails[0]?.subject).toContain("دعوة مالك جديد لجهتك المنظِّمة");
      expect(text).toContain("Najd Events");
      expect(text).toMatch(/Time: .*\d{2}:\d{2}.*, Riyadh time/);
      expect(text).toContain("Device: Chrome on Windows");
      for (const language of ["ar", "en"] as const) {
        expect(text).toContain(teamPage(org.id, language));
        expect(html).toContain(`href="${teamPage(org.id, language)}"`);
      }
      // The address is masked in the notice, and the invite's own link is in nobody else's mailbox.
      expect(text).not.toContain(next);
      expect(text).not.toContain(tokenFor(next));
    });

    it("lets an older sign-in invite an editor, and tells nobody", async () => {
      const org = await newOrganizer();
      const colleague = newEmail("colleague");
      await grownOld(org.boss);
      const before = test.mail.to(org.boss.email).length;
      const sent = await call("POST", `/v1/organizers/${org.id}/invites`, org.boss.cookie, {
        email: colleague,
      });
      expect(sent.statusCode).toBe(201);
      await test.deferred.idle();
      expect(test.mail.to(org.boss.email)).toHaveLength(before);
    });

    it("keeps no notice either when the invite itself could not be sent", async () => {
      const org = await newOrganizer();
      test.mail.failing = true;
      try {
        expect(answer(await inviteOwner(org.id, org.boss, newEmail("next")))).toEqual([
          503,
          "email_unavailable",
        ]);
      } finally {
        test.mail.failing = false;
      }
      expect(await ownerInvites(org.id)).toEqual([]);
      expect(await mailsOf(org.boss.email, "A new owner was invited")).toEqual([]);
      expect(await actionsOf(org.id)).toEqual([
        "organizer.owner.invite",
        "organizer.member.invite_cancel",
      ]);
    });
  });

  describe("handing over", () => {
    it("asks the next owner's older sign-in for the code; until then nothing has changed", async () => {
      const org = await newOrganizer();
      await inviteOwner(org.id, org.boss, org.editor.email);
      const token = tokenFor(org.editor.email);
      await grownOld(org.editor);
      expect(answer(await accept(org.editor, token))).toEqual(ASKED);
      expect(await rolesIn(org.id)).toEqual({ [org.boss.id]: "owner", [org.editor.id]: "editor" });
      expect(await ownerInvites(org.id)).toEqual([{ email: org.editor.email }]);
      expect(await actionsOf(org.id)).toEqual(["organizer.owner.invite"]);
      expect(await mailsOf(org.boss.email, "has a new owner")).toEqual([]);

      await confirmItsMe(org.editor);
      const accepted = await accept(org.editor, token);
      expect([accepted.statusCode, accepted.json()]).toEqual([200, { organizerId: org.id }]);
      expect(await rolesIn(org.id)).toEqual({ [org.boss.id]: "editor", [org.editor.id]: "owner" });
      expect(await actionsOf(org.id)).toEqual([
        "organizer.owner.invite",
        "organizer.member.join",
        "organizer.owner.transfer",
      ]);
      // The link works once.
      expect((await accept(org.editor, token)).statusCode).toBe(410);
    });

    it("tells the owner until now and the new one, each once, from the browser it was accepted in", async () => {
      const org = await newOrganizer();
      await inviteOwner(org.id, org.boss, org.editor.email);
      expect((await accept(org.editor, tokenFor(org.editor.email))).statusCode).toBe(200);
      const [toFormer, ...moreToFormer] = await mailsOf(org.boss.email, "has a new owner");
      const [toNew, ...moreToNew] = await mailsOf(org.editor.email, "You now own an organizer");
      expect([moreToFormer, moreToNew]).toEqual([[], []]);
      for (const mail of [toFormer, toNew]) {
        expect(mail?.text).toContain("Najd Events");
        expect(mail?.text).toContain("Device: Safari on iOS");
        expect(mail?.text).toMatch(/Time: .*, Riyadh time/);
        expect(mail?.html).toContain(`href="${teamPage(org.id, "en")}"`);
        expect(mail?.html).toContain(`href="${teamPage(org.id, "ar")}"`);
        expect(mail?.text).toContain("/en/contact");
      }
      expect(toFormer?.text).toContain("You stay on the team as an editor.");
      expect(toFormer?.text).not.toContain(org.editor.email);
    });

    it("keeps the handover when an email fails, and logs the step without an address", async () => {
      const org = await newOrganizer();
      await inviteOwner(org.id, org.boss, org.editor.email);
      const token = tokenFor(org.editor.email);
      await test.deferred.idle();
      const from = lines.length;
      test.mail.failing = true;
      try {
        expect((await accept(org.editor, token)).statusCode).toBe(200);
        await test.deferred.idle();
      } finally {
        test.mail.failing = false;
      }
      expect(await rolesIn(org.id)).toEqual({ [org.boss.id]: "editor", [org.editor.id]: "owner" });
      const logged = lines.slice(from).filter((line) => line.includes("staff.owner_notice_failed"));
      expect(logged.map((line) => (JSON.parse(line) as { step?: string }).step)).toEqual([
        "handed_over",
        "handed_over",
      ]);
      expect(lines.slice(from).join("\n")).not.toMatch(/@owners\.test|Najd Events/);
    });

    it("gives a new account nothing until its code: the link and a password only make the account", async () => {
      const org = await newOrganizer();
      const next = newEmail("next");
      await inviteOwner(org.id, org.boss, next);
      const token = tokenFor(next);
      const made = await publicPost("/v1/staff/invites/accept-new", { token, password: PASSWORD });
      expect(made.statusCode).toBe(200);
      expect(await rolesIn(org.id)).toEqual({ [org.boss.id]: "owner", [org.editor.id]: "editor" });
      expect(await ownerInvites(org.id)).toEqual([{ email: next }]);
      expect(await mailsOf(org.boss.email, "has a new owner")).toEqual([]);
      // The link still opens the invite, for the account that is there now.
      const seen = await publicPost("/v1/staff/invites/inspect", { token });
      expect(seen.json()).toMatchObject({ role: "owner", email: next, accountExists: true });
      expect(
        answer(await publicPost("/v1/staff/invites/accept-new", { token, password: PASSWORD })),
      ).toEqual([409, "sign_in_to_accept"]);

      const { challengeToken } = made.json<{ challengeToken: string }>();
      const signedIn = await postCode(test, challengeToken, test.mail.lastCode(next));
      expect(signedIn.statusCode).toBe(200);
      expect(await rolesIn(org.id)).toEqual({ [org.boss.id]: "owner", [org.editor.id]: "editor" });
      const [account] = await owner<{ id: string }>("SELECT id FROM staff_user WHERE email = $1", [
        next,
      ]);
      const heir = { id: account?.id ?? "", email: next, cookie: sessionCookieOf(signedIn) };
      expect((await accept(heir, token)).statusCode).toBe(200);
      expect(await rolesIn(org.id)).toEqual({
        [org.boss.id]: "editor",
        [org.editor.id]: "editor",
        [heir.id]: "owner",
      });
      expect(await mailsOf(org.boss.email, "has a new owner")).toHaveLength(1);
    });

    it("lets a new account that stopped before its code come back another day and accept", async () => {
      const org = await newOrganizer();
      const next = newEmail("next");
      await inviteOwner(org.id, org.boss, next);
      const token = tokenFor(next);
      await publicPost("/v1/staff/invites/accept-new", { token, password: PASSWORD });
      await owner(
        "UPDATE staff_login_challenge SET expires_at = now() - interval '1 second' WHERE staff_user_id = (SELECT id FROM staff_user WHERE email = $1)",
        [next],
      );
      await owner("DELETE FROM auth_throttle");
      const first = await postPassword(test, next);
      const done = await postCode(
        test,
        first.json<{ challengeToken: string }>().challengeToken,
        test.mail.lastCode(next),
      );
      const accepted = await call("POST", "/v1/staff/invites/accept", sessionCookieOf(done), {
        token,
      });
      expect(accepted.statusCode).toBe(200);
    });

    it("lets an older sign-in accept an editor's invite, and tells nobody", async () => {
      const org = await newOrganizer();
      const colleague = await person("colleague");
      await call("POST", `/v1/organizers/${org.id}/invites`, org.boss.cookie, {
        email: colleague.email,
      });
      await grownOld(colleague);
      const before = test.mail.sent.length;
      expect((await accept(colleague, tokenFor(colleague.email))).statusCode).toBe(200);
      await test.deferred.idle();
      expect(test.mail.sent).toHaveLength(before);
    });

    it("refuses somebody the invite was not sent to, fresh or not, and names no address", async () => {
      const org = await newOrganizer();
      await inviteOwner(org.id, org.boss, org.editor.email);
      const stranger = await person("stranger");
      const refused = await accept(stranger, tokenFor(org.editor.email));
      expect(refused.statusCode).toBe(403);
      expect(refused.json<{ code: string }>().code).not.toBe("reauth_required");
      expect(refused.body).not.toContain("@");
      expect(await rolesIn(org.id)).toEqual({ [org.boss.id]: "owner", [org.editor.id]: "editor" });
    });
  });

  describe("removing a member", () => {
    it("asks an older sign-in for the code before a former owner goes, then tells both of them", async () => {
      const org = await handedOver();
      await grownOld(org.present);
      const actions = await actionsOf(org.id);
      expect(answer(await remove(org.id, org.present, org.former))).toEqual(ASKED);
      expect(await rolesIn(org.id)).toEqual({
        [org.former.id]: "editor",
        [org.present.id]: "owner",
      });
      expect(await actionsOf(org.id)).toEqual(actions);
      expect(await mailsOf(org.former.email, "no longer on your organizer's team")).toEqual([]);

      await confirmItsMe(org.present);
      expect((await remove(org.id, org.present, org.former)).statusCode).toBe(204);
      expect(await rolesIn(org.id)).toEqual({ [org.present.id]: "owner" });
      expect(await actionsOf(org.id)).toEqual([...actions, "organizer.member.remove"]);
      const toOwner = await mailsOf(org.present.email, "The former owner was removed");
      const toFormer = await mailsOf(org.former.email, "no longer on your organizer's team");
      expect([toOwner.length, toFormer.length]).toEqual([1, 1]);
      for (const mail of [...toOwner, ...toFormer]) {
        expect(mail.text).toContain("Najd Events");
        expect(mail.text).toContain("Device: Chrome on Windows");
        expect(mail.text).toMatch(/Time: .*, Riyadh time/);
      }
      expect(toOwner[0]?.html).toContain(`href="${teamPage(org.id, "en")}"`);
      // The team page is closed to the person who was removed: their button is the way to us.
      expect(toFormer[0]?.html).not.toContain(teamPage(org.id, "en"));
      expect(toFormer[0]?.html).toContain("/en/contact");
      expect(toOwner[0]?.text).not.toContain(org.former.email);
      expect(toFormer[0]?.text).not.toContain(org.present.email);
      // A second press finds nobody.
      expect((await remove(org.id, org.present, org.former)).statusCode).toBe(404);
    });

    it("removes an editor who never owned the organizer at once, and tells nobody", async () => {
      const org = await newOrganizer();
      await grownOld(org.boss);
      const before = test.mail.sent.length;
      expect((await remove(org.id, org.boss, org.editor)).statusCode).toBe(204);
      expect(await rolesIn(org.id)).toEqual({ [org.boss.id]: "owner" });
      await test.deferred.idle();
      expect(test.mail.sent).toHaveLength(before);
    });

    it("lets a former owner leave without a code", async () => {
      const org = await handedOver();
      await grownOld(org.former);
      const left = await call("DELETE", `/v1/organizers/${org.id}/members/me`, org.former.cookie);
      expect(left.statusCode).toBe(204);
      expect(await rolesIn(org.id)).toEqual({ [org.present.id]: "owner" });
    });

    it("answers 404 for a former owner of another organizer, and touches nothing there", async () => {
      const mine = await newOrganizer();
      const other = await handedOver();
      expect((await remove(mine.id, mine.boss, other.former)).statusCode).toBe(404);
      expect(await rolesIn(other.id)).toEqual({
        [other.former.id]: "editor",
        [other.present.id]: "owner",
      });
    });
  });
});
