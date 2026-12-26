import { MESSAGES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { ApiRequest, ApiResult, Client } from "#src/api/client.ts";
import {
  isolatedLtr,
  requestCode,
  resendCode,
  signUp,
  verifyCode,
  westernDigits,
} from "#src/auth/sign-in-api.ts";
import { consentStepDue } from "#src/marketing/marketing-flow.ts";

const headers = new Headers();
const ok = (body: unknown, status = 200): ApiResult => ({ kind: "ok", status, body, headers });
const MESSAGE = { ar: "رسالة", en: "Message" };
const fail = (status: number, code: string, details: Record<string, unknown> = {}): ApiResult => ({
  kind: "error",
  status,
  code,
  message: MESSAGE,
  details,
  headers,
});
const TOKENS = { accessToken: "a", refreshToken: "r", expiresInSeconds: 3600, player: { id: "p" } };

function setup(answer: ApiResult) {
  const calls: ApiRequest[] = [];
  const offered: unknown[] = [];
  const started: unknown[] = [];
  const client: Client = {
    request: async (request) => {
      calls.push(request);
      return answer;
    },
  };
  const deps = {
    client,
    // Accepts what a session would: a token pair (the phone) or `signedIn: true` (the web, ADR-818).
    session: {
      start: async (body: unknown) => {
        offered.push(body);
        const accepted =
          typeof body === "object" &&
          body !== null &&
          ("accessToken" in body || (body as { signedIn?: unknown }).signedIn === true);
        if (accepted) {
          started.push(body);
        }
        return accepted;
      },
    },
    now: () => 5_000,
  };
  return { deps, calls, started, offered };
}

const VERSIONS = { terms: "0.1", privacy: "0.1" };

describe("requestCode", () => {
  it("sends the contact with the accepted versions and reads the times", async () => {
    const { deps, calls } = setup(
      ok(
        {
          challengeToken: "t",
          expiresInSeconds: 240,
          resendAfterSeconds: 60,
          emailFallbackAfterSeconds: 30,
        },
        202,
      ),
    );
    expect(
      await requestCode(deps, {
        channel: "phone",
        value: "0551234567",
        lang: "ar",
        versions: VERSIONS,
      }),
    ).toEqual({
      type: "code_sent",
      contact: "0551234567",
      challengeToken: "t",
      now: 5_000,
      expiresInSeconds: 240,
      resendAfterSeconds: 60,
      emailFallbackAfterSeconds: 30,
    });
    expect(calls[0]).toEqual({
      method: "POST",
      path: "/v1/auth/code",
      body: { channel: "phone", value: "0551234567", lang: "ar", accept: VERSIONS },
    });
  });

  it("passes the earlier challenge when switching to email, with no email offer for email", async () => {
    const { deps, calls } = setup(ok({ challengeToken: "t2" }, 202));
    const event = await requestCode(deps, {
      channel: "email",
      value: "a@b.sa",
      lang: "en",
      versions: VERSIONS,
      previous: "t1",
    });
    expect(event).toMatchObject({
      type: "code_sent",
      resendAfterSeconds: 60,
      emailFallbackAfterSeconds: null,
    });
    expect(calls[0]?.body).toMatchObject({ previous: "t1" });
  });

  it("refuses with the API's message, offering email when it says so", async () => {
    expect(
      await requestCode(setup(fail(422, "phone_not_supported", { emailOffered: true })).deps, {
        channel: "phone",
        value: "+1 415",
        lang: "en",
        versions: VERSIONS,
      }),
    ).toEqual({ type: "refused", problem: MESSAGE, offerEmail: true });
    expect(
      await requestCode(setup({ kind: "network" }).deps, {
        channel: "phone",
        value: "x",
        lang: "en",
        versions: VERSIONS,
      }),
    ).toMatchObject({
      type: "refused",
      problem: { en: expect.stringContaining("couldn't be reached") },
      offerEmail: false,
    });
    expect(
      await requestCode(setup(ok({ wrong: true })).deps, {
        channel: "phone",
        value: "x",
        lang: "en",
        versions: VERSIONS,
      }),
    ).toEqual({ type: "refused", problem: null, offerEmail: false });
  });
});

describe("resendCode", () => {
  it("restarts the wait, ends on a challenge that is over, refuses otherwise", async () => {
    expect(
      await resendCode(setup(ok({ expiresInSeconds: 240, resendAfterSeconds: 90 }, 202)).deps, {
        challengeToken: "t",
        lang: "ar",
      }),
    ).toEqual({
      type: "resent",
      now: 5_000,
      expiresInSeconds: 240,
      resendAfterSeconds: 90,
    });
    expect(
      await resendCode(setup(fail(410, "challenge_expired")).deps, {
        challengeToken: "t",
        lang: "ar",
      }),
    ).toEqual({
      type: "expired",
      problem: MESSAGE,
    });
    // Sent as often as it may be: the way on is a new request, not a button that never works again.
    expect(
      await resendCode(setup(fail(429, "resend_limit")).deps, { challengeToken: "t", lang: "ar" }),
    ).toEqual({ type: "expired", problem: MESSAGE });
    expect(
      await resendCode(setup(fail(429, "resend_too_soon")).deps, {
        challengeToken: "t",
        lang: "ar",
      }),
    ).toEqual({
      type: "refused",
      problem: MESSAGE,
    });
  });
});

const busy = (seconds: unknown) =>
  setup(fail(429, "rate_limited", { retryAfterSeconds: seconds })).deps;

describe("a moment to wait", () => {
  const input = { channel: "phone", value: "0551234567", lang: "ar", versions: VERSIONS } as const;

  it("becomes the time from which the person can ask again, for a code and for the next one", async () => {
    const wait = { type: "asked_to_wait", until: 33_000 };
    expect(await requestCode(busy(28), input)).toEqual(wait);
    expect(await resendCode(busy(28), { challengeToken: "t", lang: "ar" })).toEqual(wait);
  });

  it("stays a refusal in the API's words when the answer names no time", async () => {
    for (const seconds of [undefined, 0, "28"]) {
      expect(await requestCode(busy(seconds), input)).toMatchObject({
        type: "refused",
        problem: MESSAGE,
      });
    }
  });
});

describe("verifyCode", () => {
  it("keeps a returning player's tokens and signs them in", async () => {
    const { deps, started, calls } = setup(ok(TOKENS));
    expect(await verifyCode(deps, { challengeToken: "t", code: "123456" })).toEqual({
      type: "signed_in",
    });
    expect(started).toEqual([TOKENS]);
    expect(calls[0]).toEqual({
      method: "POST",
      path: "/v1/auth/verify",
      body: { challengeToken: "t", code: "123456" },
    });
  });

  it("signs in through the web session's answer, which holds no token", async () => {
    const web = { signedIn: true, expiresInSeconds: 3600, player: { id: "p" } };
    const { deps, started } = setup(ok(web));
    expect(await verifyCode(deps, { challengeToken: "t", code: "123456" })).toEqual({
      type: "signed_in",
    });
    expect(started).toEqual([web]);
  });

  it("refuses a 200 that the session does not take and that is no profile step", async () => {
    const { deps, started, offered } = setup(ok({ signedIn: false }));
    expect(await verifyCode(deps, { challengeToken: "t", code: "1" })).toEqual({
      type: "refused",
      problem: null,
    });
    expect([offered, started]).toEqual([[{ signedIn: false }], []]);
  });

  it("takes a new contact to the profile step", async () => {
    const { deps, started } = setup(ok({ isNew: true, signupToken: "s" }));
    expect(await verifyCode(deps, { challengeToken: "t", code: "1" })).toEqual({
      type: "new_player",
      signupToken: "s",
    });
    expect(started).toEqual([]);
  });

  it("ends a code with its last try, in words that say what to do", async () => {
    for (const details of [{ attemptsLeft: 0 }, {}])
      expect(
        await verifyCode(setup(fail(401, "invalid_code", details)).deps, {
          challengeToken: "t",
          code: "1",
        }),
      ).toEqual({ type: "expired", problem: MESSAGES["me.codeOver"] });
  });

  it("counts a wrong code, ends an expired one, refuses a banned account", async () => {
    expect(
      await verifyCode(setup(fail(401, "invalid_code", { attemptsLeft: 1 })).deps, {
        challengeToken: "t",
        code: "1",
      }),
    ).toEqual({ type: "wrong_code", attemptsLeft: 1, problem: MESSAGE });
    expect(
      await verifyCode(setup(fail(410, "challenge_expired")).deps, {
        challengeToken: "t",
        code: "1",
      }),
    ).toEqual({
      type: "expired",
      problem: MESSAGE,
    });
    expect(
      await verifyCode(
        setup(fail(403, "account_banned", { reason: "abuse", appealEmail: "a@questify.test" }))
          .deps,
        { challengeToken: "t", code: "1" },
      ),
    ).toEqual({ type: "banned", notice: { reason: "abuse", appealEmail: "a@questify.test" } });
    expect(
      await verifyCode(setup(fail(403, "account_banned")).deps, { challengeToken: "t", code: "1" }),
    ).toEqual({ type: "banned", notice: { reason: null, appealEmail: "" } });
  });
});

/** Whether a player who never answered would be asked about offers now. */
const offersDue = (id: string): boolean =>
  consentStepDue({ id, marketing: { asked: false, canOptIn: true } });

describe("signUp", () => {
  it("signs a new player in, or says why not", async () => {
    const { deps, started, calls } = setup(ok(TOKENS, 201));
    const input = { signupToken: "s", username: "sara", birthYear: 1995, avatar: "fox" };
    expect(await signUp(deps, input)).toEqual({ type: "signed_in" });
    expect(started).toEqual([TOKENS]);
    expect(calls[0]).toEqual({ method: "POST", path: "/v1/auth/signup", body: input });
    const refusedStart = setup(ok({ player: { id: "p" } }, 201));
    expect(await signUp(refusedStart.deps, input)).toEqual({ type: "refused", problem: null });
    expect(refusedStart.started).toEqual([]);
    expect(await signUp(setup(fail(422, "too_young")).deps, input)).toEqual({
      type: "refused",
      problem: MESSAGE,
    });
    for (const code of ["username_blocked", "invalid_username"]) {
      expect(await signUp(setup(fail(422, code)).deps, input)).toEqual({
        type: "refused",
        problem: MESSAGE,
        aboutName: true,
      });
    }
    expect(await signUp(setup(fail(410, "signup_expired")).deps, input)).toEqual({
      type: "expired",
      problem: MESSAGE,
    });
  });

  it("says when only the name is taken, so another one can be tried", async () => {
    const input = { signupToken: "s", username: "sara", birthYear: 1995, avatar: "fox" };
    expect(await signUp(setup(fail(409, "username_taken")).deps, input)).toEqual({
      type: "refused",
      problem: MESSAGE,
      aboutName: true,
      nameTaken: true,
    });
  });

  it("leaves the question about offers for the next launch, on a phone and in the browser", async () => {
    const input = { signupToken: "s", username: "sara", birthYear: 1995, avatar: "fox" };
    await signUp(setup(ok({ ...TOKENS, player: { id: "made-1" } }, 201)).deps, input);
    expect(offersDue("made-1")).toBe(false);
    const web = { signedIn: true, expiresInSeconds: 3600, player: { id: "made-2" } };
    await signUp(setup(ok(web, 201)).deps, input);
    expect(offersDue("made-2")).toBe(false);
  });

  it("still lets a player who comes back be asked", async () => {
    const back = setup(ok({ ...TOKENS, player: { id: "back-1" } }));
    expect(await verifyCode(back.deps, { challengeToken: "t", code: "1" })).toEqual({
      type: "signed_in",
    });
    expect(offersDue("back-1")).toBe(true);
  });
});

describe("the terms changing under the person", () => {
  it("asks to accept them again with the versions the API names", async () => {
    const answer = fail(422, "acceptance_required", {
      documents: [
        { id: "terms_of_use", version: "0.2" },
        { id: "privacy_policy", version: "0.1" },
      ],
    });
    expect(
      await requestCode(setup(answer).deps, {
        channel: "phone",
        value: "x",
        lang: "ar",
        versions: VERSIONS,
      }),
    ).toEqual({
      type: "versions_changed",
      versions: { terms: "0.2", privacy: "0.1" },
      problem: {
        ar: expect.any(String),
        en: "The terms or the privacy policy changed. Read them, then accept.",
      },
    });
    const thin = fail(422, "acceptance_required", { documents: "none" });
    expect(
      await requestCode(setup(thin).deps, {
        channel: "phone",
        value: "x",
        lang: "ar",
        versions: VERSIONS,
      }),
    ).toMatchObject({ type: "versions_changed", versions: undefined });
  });
});

describe("typed numbers and contacts", () => {
  it("reads Arabic-Indic and Persian digits as Western, trimmed", () => {
    expect(westernDigits(" ١٩٩٥ ")).toBe("1995");
    expect(westernDigits("۱۲۳۴۵۶")).toBe("123456");
    expect(westernDigits("2001")).toBe("2001");
  });

  it("keeps a phone or email left to right inside Arabic text", () => {
    expect(isolatedLtr("+966551234567")).toBe("⁦+966551234567⁩");
  });
});
