import { MESSAGES, type LocalizedText, type SignupAcceptance } from "@questify/shared";

export type Channel = "phone" | "email";

/**
 * What a banned account is told after the right code (FR-1417, FR-1606, T-705): the ban's reason code (null when none is
 * on record) and the address appeals go to.
 */
export type BanNotice = Readonly<{ reason: string | null; appealEmail: string }>;

type Problem = LocalizedText | null;

/** A code on its way: where it went, what checks it, and when another one, or the way by email, may be asked for (ms). */
export type SentCode = Readonly<{
  channel: Channel;
  contact: string;
  challengeToken: string;
  /** Until when it can be typed. */
  expiresAt: number;
  resendAt: number;
  /** For a phone only (FR-1812). */
  emailOfferAt: number | null;
}>;

/** Where the sign-in stands. Each screen renders one step; nothing here talks to the network. */
export type SignInState =
  | Readonly<{
      step: "contact";
      channel: Channel;
      problem: Problem;
      /** A non-Saudi number was typed: the screen offers email (FR-108). */
      offerEmail: boolean;
      /** When the server takes the next request for a code, for a person it asked to wait (ms). */
      waitUntil: number | null;
      /**
       * The code the person came back from. The next request names it, so it ends (FR-1812); the same contact goes on with
       * it for a while (`goesOnWith`).
       */
      earlier: SentCode | undefined;
    }>
  | (SentCode & Readonly<{ step: "code"; attemptsLeft: number | null; problem: Problem }>)
  | Readonly<{
      step: "profile";
      channel: Channel;
      signupToken: string;
      problem: Problem;
      /** What is wrong is the name, so it is said under the name. */
      aboutName?: boolean | undefined;
    }>
  | Readonly<{ step: "done" }>
  | Readonly<{ step: "banned"; notice: BanNotice }>;

/** A request that came to nothing for now. */
type NotNow =
  /** Too many people ask at once, or this one asked a moment ago: the server says from when it takes the next request. */
  | Readonly<{ type: "asked_to_wait"; until: number }>
  | Readonly<{
      type: "refused";
      problem: Problem;
      offerEmail?: boolean;
      /** The name of a new player is what is wrong with the profile. */
      aboutName?: boolean;
      /** Another player has this name already, and the next one may be tried. */
      nameTaken?: boolean;
    }>;

export type SignInEvent =
  /** The terms or privacy changed since the screen loaded them (422 `acceptance_required`): accept again (T-110). */
  | Readonly<{ type: "versions_changed"; versions: SignupAcceptance | undefined; problem: Problem }>
  | Readonly<{ type: "channel_chosen"; channel: Channel }>
  | Readonly<{
      type: "code_sent";
      contact: string;
      challengeToken: string;
      now: number;
      expiresInSeconds: number;
      resendAfterSeconds: number;
      emailFallbackAfterSeconds: number | null;
    }>
  /** The person came back from the code and keeps the contact: that code still stands. `why`: no other one is sent now. */
  | Readonly<{ type: "code_kept"; why?: NotNow }>
  | Readonly<{ type: "resent"; now: number; expiresInSeconds: number; resendAfterSeconds: number }>
  | NotNow
  | Readonly<{ type: "wrong_code"; attemptsLeft: number; problem: Problem }>
  /** The code is over: by its time, or by its last try. */
  | Readonly<{ type: "expired"; problem: Problem }>
  | Readonly<{ type: "new_player"; signupToken: string }>
  | Readonly<{ type: "signed_in" }>
  | Readonly<{ type: "banned"; notice: BanNotice }>
  /** Back, by the button or by Android's: one step, never out of the sign-in. */
  | Readonly<{ type: "back" }>;

type Contact = Extract<SignInState, { step: "contact" }>;
type Code = Extract<SignInState, { step: "code" }>;
type Profile = Extract<SignInState, { step: "profile" }>;
type LiveState = Contact | Code | Profile;

/** The first step: the phone, with the terms beside the button. */
export function startSignIn(): SignInState {
  return contactStep("phone", null);
}

const contactStep = (
  channel: Channel,
  problem: Problem,
  earlier: SentCode | undefined = undefined,
): Contact => ({
  step: "contact",
  channel,
  problem,
  offerEmail: false,
  waitUntil: null,
  earlier,
});

type To = Readonly<{ channel: Channel; contact: string }>;

/** Whether the code a person came back from went to this contact and can still be typed. */
const lives = (earlier: SentCode | undefined, to: To, now: number): earlier is SentCode =>
  earlier?.channel === to.channel && earlier.contact === to.contact && now < earlier.expiresAt;

/**
 * Whether a person who came back from a code goes on with it: to the same contact, while it can be typed and the server
 * would not send another one yet. After that the button does what it says, and a new code goes out.
 */
export const goesOnWith = (earlier: SentCode | undefined, to: To, now: number): boolean =>
  lives(earlier, to, now) && now < earlier.resendAt;

/**
 * What a request for a code came to, for a person who came back from one. The server ends that one only when the next has
 * gone out: when it sends none now, the code that can still be typed stands there again, with the answer at its step.
 */
export const orKept = (
  answer: SignInEvent,
  earlier: SentCode | undefined,
  to: To,
  now: number,
): SignInEvent =>
  (answer.type === "asked_to_wait" || answer.type === "refused") && lives(earlier, to, now)
    ? { type: "code_kept", why: answer }
    : answer;

const codeStep = (sent: SentCode): Code => ({
  step: "code",
  channel: sent.channel,
  contact: sent.contact,
  challengeToken: sent.challengeToken,
  expiresAt: sent.expiresAt,
  resendAt: sent.resendAt,
  emailOfferAt: sent.emailOfferAt,
  attemptsLeft: null,
  problem: null,
});

const sentOf = (state: Code): SentCode => ({
  channel: state.channel,
  contact: state.contact,
  challengeToken: state.challengeToken,
  expiresAt: state.expiresAt,
  resendAt: state.resendAt,
  emailOfferAt: state.emailOfferAt,
});

const inMs = (now: number, seconds: number): number => now + seconds * 1000;

/** What happens to the code itself: the person stays on its step. */
function onCode(state: Code, event: SignInEvent): Code {
  switch (event.type) {
    case "resent":
      return {
        ...state,
        expiresAt: inMs(event.now, event.expiresInSeconds),
        resendAt: inMs(event.now, event.resendAfterSeconds),
        attemptsLeft: null,
        problem: null,
      };
    case "asked_to_wait":
      return { ...state, resendAt: event.until, problem: null };
    case "wrong_code":
      return { ...state, attemptsLeft: event.attemptsLeft, problem: event.problem };
    // What is said now is why this try did not go through, not how the one before it went; and it is never silent.
    case "refused":
      return {
        ...state,
        attemptsLeft: null,
        problem: event.problem ?? MESSAGES["error.generic"],
      };
    default:
      return state;
  }
}

function fromCode(state: Code, event: SignInEvent): SignInState {
  switch (event.type) {
    // An ended code goes back to the contact step: a new code is a new request, and the server takes that as soon as it
    // would have sent this one again.
    case "expired":
      return { ...contactStep(state.channel, event.problem), waitUntil: state.resendAt };
    // A banned account: the notice replaces the sign-in.
    case "banned":
      return { step: "banned", notice: event.notice };
    case "new_player":
      return {
        step: "profile",
        channel: state.channel,
        signupToken: event.signupToken,
        problem: null,
      };
    // The email offer after 30 seconds (FR-1812), or a number that was typed wrong.
    case "channel_chosen":
      return contactStep(event.channel, null, sentOf(state));
    case "back":
      return contactStep(state.channel, null, sentOf(state));
    default:
      return onCode(state, event);
  }
}

/** The step of the code the person came back from, with the reason why no other one is sent now. */
function backAtCode(state: Contact, why: NotNow | undefined): SignInState {
  if (state.earlier === undefined) return state;
  const code = codeStep(state.earlier);
  return why === undefined ? code : onCode(code, why);
}

function fromContact(state: Contact, event: SignInEvent): SignInState {
  switch (event.type) {
    case "channel_chosen":
      return {
        ...state,
        channel: event.channel,
        problem: null,
        offerEmail: false,
        waitUntil: null,
      };
    case "refused":
      return {
        ...state,
        problem: event.problem,
        offerEmail: event.offerEmail === true,
        waitUntil: null,
      };
    case "asked_to_wait":
      return { ...state, problem: null, offerEmail: false, waitUntil: event.until };
    case "code_kept":
      return backAtCode(state, event.why);
    case "code_sent":
      return codeStep({
        channel: state.channel,
        contact: event.contact,
        challengeToken: event.challengeToken,
        expiresAt: inMs(event.now, event.expiresInSeconds),
        resendAt: inMs(event.now, event.resendAfterSeconds),
        emailOfferAt:
          event.emailFallbackAfterSeconds === null
            ? null
            : inMs(event.now, event.emailFallbackAfterSeconds),
      });
    default:
      return state;
  }
}

/** The way on from the profile step is only `signed_in`; an ended signup token, or Back, needs a new code. */
function fromProfile(state: Profile, event: SignInEvent): SignInState {
  switch (event.type) {
    case "refused":
      return { ...state, problem: event.problem, aboutName: event.aboutName };
    case "expired":
      return contactStep(state.channel, event.problem);
    case "back":
      return contactStep(state.channel, null);
    default:
      return state;
  }
}

/** Steps nothing moves on from: signed in, or a banned account's notice (the screen's Close leaves it). */
const ENDED: ReadonlySet<SignInState["step"]> = new Set(["done", "banned"]);
const hasEnded = (state: SignInState): state is Exclude<SignInState, LiveState> =>
  ENDED.has(state.step);

/**
 * Moves the sign-in on. New versions of the terms bring the person back to the button that accepts them. A join that was
 * tapped before is no part of it: it waits beside it, and leaving the sign-in drops it (`join/waiting.ts`, ADR-089).
 */
export function signInStep(state: SignInState, event: SignInEvent): SignInState {
  if (hasEnded(state)) {
    return state;
  }
  return anyStep(state, event) ?? fromStep(state, event);
}

/** The events every live step answers the same way, before its own: signed in, new terms. */
function anyStep(state: LiveState, event: SignInEvent): SignInState | undefined {
  if (event.type === "signed_in") {
    return { step: "done" };
  }
  if (event.type === "versions_changed") {
    const earlier = state.step === "contact" ? state.earlier : undefined;
    return contactStep(state.channel, event.problem, earlier);
  }
  return undefined;
}

function fromStep(state: LiveState, event: SignInEvent): SignInState {
  switch (state.step) {
    case "contact":
      return fromContact(state, event);
    case "code":
      return fromCode(state, event);
    case "profile":
      return fromProfile(state, event);
  }
}
