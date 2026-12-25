import { MESSAGES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  goesOnWith,
  orKept,
  signInStep,
  startSignIn,
  type SignInEvent,
  type SignInState,
} from "#src/auth/sign-in-flow.ts";

const PROBLEM = { ar: "خطأ", en: "Error" };

const run = (state: SignInState, ...events: SignInEvent[]) => events.reduce(signInStep, state);

const SENT = {
  type: "code_sent",
  contact: "+966551234567",
  challengeToken: "token",
  now: 1_000,
  expiresInSeconds: 300,
  resendAfterSeconds: 60,
  emailFallbackAfterSeconds: 30,
} as const;

/** The code that `SENT` stands for, as a person who goes back finds it again. */
const EARLIER = {
  channel: "phone",
  contact: "+966551234567",
  challengeToken: "token",
  expiresAt: 301_000,
  resendAt: 61_000,
  emailOfferAt: 31_000,
} as const;

/** Up to the code step. */
const toCode = () => run(startSignIn(), SENT);

const CONTACT = {
  step: "contact",
  channel: "phone",
  problem: null,
  offerEmail: false,
  waitUntil: null,
  earlier: undefined,
} as const;

describe("the sign-in flow", () => {
  it("goes from the contact to the code, with the resend and email-offer times", () => {
    expect(startSignIn()).toEqual(CONTACT);
    expect(toCode()).toEqual({
      step: "code",
      ...EARLIER,
      attemptsLeft: null,
      problem: null,
    });
  });

  it("switches the contact step's channel, and offers email for a number it cannot text", () => {
    const contact = startSignIn();
    const refused = run(contact, { type: "refused", problem: PROBLEM, offerEmail: true });
    expect(refused).toMatchObject({ step: "contact", problem: PROBLEM, offerEmail: true });
    expect(run(refused, { type: "channel_chosen", channel: "email" })).toMatchObject({
      step: "contact",
      channel: "email",
      problem: null,
      offerEmail: false,
    });
    expect(run(contact, { type: "refused", problem: PROBLEM })).toMatchObject({
      offerEmail: false,
    });
  });

  it("counts wrong codes, resends with fresh tries, and goes back on an ended code", () => {
    const wrong = run(toCode(), { type: "wrong_code", attemptsLeft: 2, problem: PROBLEM });
    expect(wrong).toMatchObject({ step: "code", attemptsLeft: 2, problem: PROBLEM });
    const resent = { now: 70_000, expiresInSeconds: 300, resendAfterSeconds: 60 };
    expect(run(wrong, { type: "resent", ...resent })).toMatchObject({
      step: "code",
      expiresAt: 370_000,
      resendAt: 130_000,
      attemptsLeft: null,
      problem: null,
    });
    // The next try did not go through at all: that is said, not the tries that were left.
    expect(run(wrong, { type: "refused", problem: PROBLEM })).toMatchObject({
      step: "code",
      attemptsLeft: null,
      problem: PROBLEM,
    });
    expect(run(wrong, { type: "refused", problem: null })).toMatchObject({
      attemptsLeft: null,
      problem: MESSAGES["error.generic"],
    });
    // An ended code is no code to go on with: only the minute stays in which the server sends no other.
    expect(run(wrong, { type: "expired", problem: PROBLEM })).toEqual({
      ...CONTACT,
      problem: PROBLEM,
      waitUntil: 61_000,
    });
  });

  it("has no email offer for an email code", () => {
    const state = run(
      startSignIn(),
      { type: "channel_chosen", channel: "email" },
      { ...SENT, contact: "a@b.sa", emailFallbackAfterSeconds: null },
    );
    expect(state).toMatchObject({ step: "code", channel: "email", emailOfferAt: null });
  });

  it("shows a banned account its notice, and nothing leads on from it (T-705)", () => {
    const notice = { reason: "cheating", appealEmail: "appeals@questify.test" };
    const banned = run(toCode(), { type: "banned", notice });
    expect(banned).toEqual({ step: "banned", notice });
    expect(run(banned, { type: "signed_in" }, SENT, { type: "back" })).toEqual(banned);
  });

  it("ignores events that do not belong to the step", () => {
    const contact = startSignIn();
    for (const event of [
      { type: "resent", now: 0, expiresInSeconds: 300, resendAfterSeconds: 60 },
      { type: "wrong_code", attemptsLeft: 1, problem: null },
      { type: "new_player", signupToken: "s" },
      { type: "code_kept" },
      { type: "back" },
    ] as const) {
      expect(run(contact, event)).toBe(contact);
    }
    const code = toCode();
    expect(run(code, { type: "code_kept" })).toBe(code);
    const profile = run(code, { type: "new_player", signupToken: "s" });
    expect(run(profile, { type: "channel_chosen", channel: "email" })).toBe(profile);
  });

  it("goes back to a new code when the signup token ends on the profile step", () => {
    const profile = run(toCode(), { type: "new_player", signupToken: "s" });
    expect(run(profile, { type: "expired", problem: PROBLEM })).toEqual({
      ...CONTACT,
      problem: PROBLEM,
    });
  });

  it("does nothing more once done", () => {
    const done = run(toCode(), { type: "signed_in" });
    for (const event of [
      { type: "back" },
      { type: "expired", problem: null },
      { type: "versions_changed", versions: undefined, problem: null },
    ] as const) {
      expect(run(done, event)).toBe(done);
    }
  });
});

describe("the end of a sign-in", () => {
  it("comes for a new player with the account, after any refused name", () => {
    const profile = run(toCode(), { type: "new_player", signupToken: "signup" });
    expect(profile).toEqual({
      step: "profile",
      channel: "phone",
      signupToken: "signup",
      problem: null,
    });
    const refused = run(profile, { type: "refused", problem: PROBLEM });
    expect(refused).toMatchObject({ step: "profile", problem: PROBLEM });
    const done = run(refused, { type: "signed_in" });
    expect(done).toEqual({ step: "done" });
    expect(run(done, { type: "signed_in" })).toBe(done);
  });

  it("comes for a returning player with the code, also after a step back", () => {
    expect(run(toCode(), { type: "signed_in" })).toEqual({ step: "done" });
    const back = run(toCode(), { type: "back" });
    expect(run(back, SENT, { type: "signed_in" })).toEqual({ step: "done" });
  });
});

describe("the way back to a number that was typed wrong (AS-07)", () => {
  it("leads from the code to the contact, with the code that is on its way", () => {
    const back = run(toCode(), { type: "back" });
    expect(back).toEqual({ ...CONTACT, earlier: EARLIER });
    // "Change" beside the number does the same, and the email offer opens the other field (FR-1812).
    expect(run(toCode(), { type: "channel_chosen", channel: "phone" })).toEqual(back);
    expect(run(toCode(), { type: "channel_chosen", channel: "email" })).toEqual({
      ...back,
      channel: "email",
    });
  });

  it("goes on with the same code when the person keeps the number, and its waits go on too", () => {
    const wrong = run(toCode(), { type: "wrong_code", attemptsLeft: 1, problem: PROBLEM });
    expect(run(wrong, { type: "back" }, { type: "code_kept" })).toEqual(toCode());
  });

  it("goes on with that code only while the server would send no other, and while it can be typed", () => {
    const same = { channel: "phone", contact: EARLIER.contact } as const;
    expect(goesOnWith(EARLIER, same, 60_999)).toBe(true);
    // From here on the button sends a new code, as it says.
    expect(goesOnWith(EARLIER, same, 61_000)).toBe(false);
    // The server asked for a long wait before the next one, and this one is over meanwhile.
    const long = { ...EARLIER, resendAt: 900_000 };
    expect(goesOnWith(long, same, 300_999)).toBe(true);
    expect(goesOnWith(long, same, 301_000)).toBe(false);
    expect(goesOnWith(EARLIER, { ...same, contact: "+966550000000" }, 2_000)).toBe(false);
    expect(goesOnWith(EARLIER, { ...same, channel: "email" }, 2_000)).toBe(false);
    expect(goesOnWith(undefined, same, 2_000)).toBe(false);
  });

  it("stands at that code again when the server sends no other one now, with the wait or the words", () => {
    const same = { channel: "phone", contact: EARLIER.contact } as const;
    const back = run(toCode(), { type: "back" });
    const wait = { type: "asked_to_wait", until: 1_900_000 } as const;
    const no = { type: "refused", problem: PROBLEM } as const;
    expect(run(back, orKept(wait, EARLIER, same, 62_000))).toEqual({
      ...toCode(),
      resendAt: 1_900_000,
    });
    expect(run(back, orKept(no, EARLIER, same, 300_999))).toEqual({
      ...toCode(),
      problem: PROBLEM,
    });
    // A code whose minutes are over, or one that went elsewhere, cannot be typed: the answer stands at the contact.
    expect(orKept(wait, EARLIER, same, 301_000)).toBe(wait);
    expect(orKept(no, EARLIER, { ...same, contact: "+966550000000" }, 62_000)).toBe(no);
    expect(orKept(wait, undefined, same, 62_000)).toBe(wait);
    // A new code ends the one before it.
    expect(orKept(SENT, EARLIER, same, 62_000)).toBe(SENT);
  });

  it("keeps the earlier code while the person changes between phone and email or is refused", () => {
    const contact = run(
      toCode(),
      { type: "back" },
      { type: "channel_chosen", channel: "email" },
      { type: "refused", problem: PROBLEM },
      { type: "asked_to_wait", until: 9_000 },
    );
    expect(contact).toMatchObject({ step: "contact", channel: "email", earlier: EARLIER });
  });

  it("leads from the last step to the contact, where a used code is not offered again", () => {
    const profile = run(toCode(), { type: "new_player", signupToken: "s" });
    expect(run(profile, { type: "back" })).toEqual(CONTACT);
  });
});

describe("a wait the server asks for", () => {
  it("is a time on the button of the contact step, not a refusal", () => {
    const waiting = run(
      startSignIn(),
      { type: "refused", problem: PROBLEM, offerEmail: true },
      { type: "asked_to_wait", until: 31_000 },
    );
    expect(waiting).toEqual({ ...CONTACT, waitUntil: 31_000 });
    expect(run(waiting, SENT)).toEqual(toCode());
    expect(run(waiting, { type: "channel_chosen", channel: "email" })).toMatchObject({
      waitUntil: null,
    });
    expect(run(waiting, { type: "refused", problem: PROBLEM })).toMatchObject({ waitUntil: null });
  });

  it("moves the time of the next code on the code step", () => {
    const wrong = run(toCode(), { type: "refused", problem: PROBLEM });
    expect(run(wrong, { type: "asked_to_wait", until: 90_000 })).toMatchObject({
      step: "code",
      resendAt: 90_000,
      problem: null,
    });
  });
});

describe("new terms while the person signs in (T-110)", () => {
  it("bring the person back to the button that accepts them", () => {
    const versions = { terms: "0.2", privacy: "0.1" };
    for (const state of [startSignIn(), toCode()]) {
      expect(run(state, { type: "versions_changed", versions, problem: PROBLEM })).toEqual({
        ...CONTACT,
        problem: PROBLEM,
      });
    }
  });
});
