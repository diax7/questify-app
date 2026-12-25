import { describe, expect, it } from "vitest";
import {
  signInStep,
  type SentCode,
  type SignInEvent,
  type SignInState,
} from "#src/auth/sign-in-flow.ts";

const NEW_VERSIONS = { terms: "0.2", privacy: "0.1" };
const PROBLEM = { ar: "خطأ", en: "Error" };
const CHANNEL = { channel: "phone" } as const;
const EARLIER: SentCode = {
  channel: "phone",
  contact: "+966551234567",
  challengeToken: "token",
  expiresAt: 2,
  resendAt: 1,
  emailOfferAt: null,
};
const CONTACT: SignInState = {
  step: "contact",
  ...CHANNEL,
  problem: null,
  offerEmail: false,
  waitUntil: null,
  earlier: undefined,
};

const LIVE: readonly SignInState[] = [
  CONTACT,
  { step: "code", ...EARLIER, attemptsLeft: null, problem: null },
  { step: "profile", ...CHANNEL, signupToken: "signup", problem: null },
];

const ENDED: readonly SignInState[] = [
  { step: "done" },
  { step: "banned", notice: { reason: null, appealEmail: "appeals@example.com" } },
];

const EVENTS: readonly SignInEvent[] = [
  { type: "signed_in" },
  { type: "versions_changed", versions: NEW_VERSIONS, problem: PROBLEM },
];

describe("the events every step answers the same way", () => {
  it.each(LIVE.map((state) => [state.step, state] as const))(
    "signs in or asks to accept new terms from the %s step",
    (_step, state) => {
      expect(signInStep(state, { type: "signed_in" })).toEqual({ step: "done" });
      expect(
        signInStep(state, { type: "versions_changed", versions: NEW_VERSIONS, problem: PROBLEM }),
      ).toEqual({ ...CONTACT, problem: PROBLEM });
    },
  );

  it.each(ENDED.map((state) => [state.step, state] as const))(
    "leaves the %s step as it is",
    (_step, state) => {
      for (const event of EVENTS) {
        expect(signInStep(state, event)).toBe(state);
      }
    },
  );

  it("keeps the code a person came back from when the terms changed meanwhile, so the next request ends it", () => {
    const back: SignInState = { ...CONTACT, earlier: EARLIER };
    expect(
      signInStep(back, { type: "versions_changed", versions: NEW_VERSIONS, problem: PROBLEM }),
    ).toEqual({ ...back, problem: PROBLEM });
  });
});
