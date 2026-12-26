import { MESSAGES, toWesternDigits, type Language, type SignupAcceptance } from "@questify/shared";
import type { ApiResult, Client } from "#src/api/client.ts";
import type { Session } from "#src/api/session.ts";
import type { BanNotice, Channel, SignInEvent } from "#src/auth/sign-in-flow.ts";
import { CODE_OVER, codeRefusalOf } from "#src/account/attempts-left.ts";
import type { DeviceLabel } from "#src/account/device-label.ts";
import { versionsFrom } from "#src/config/remote.ts";
import { askNoMoreThisRun } from "#src/marketing/marketing-flow.ts";

export type SignInDeps = Readonly<{
  client: Client;
  session: Pick<Session, "start">;
  now: () => number;
  /** This phone's label for the signed-in devices list (T-810c); undefined sends none. */
  device?: () => Promise<DeviceLabel | undefined>;
}>;

/** The body of a sign-in step with this phone's label when there is one; a failure to read it sends none. */
async function withDevice<T extends object>(deps: SignInDeps, body: T): Promise<T> {
  const device = await deps.device?.().catch(() => undefined);
  return device === undefined ? body : { ...body, device };
}

const OFFLINE = MESSAGES["signIn.offline"];

/**
 * What a person typed into a number field, in Western digits and trimmed: an Arabic phone keypad types ١٩٩٥, which
 * `Number` cannot read (it would reach the API as null). Used for the code and the birth year.
 */
export const westernDigits = (typed: string): string => toWesternDigits(typed).trim();

/** A phone number or an email kept left to right inside Arabic text (U+2066 … U+2069 isolate it). */
export const isolatedLtr = (text: string): string => `⁦${text}⁩`;

const problemOf = (answer: ApiResult) =>
  answer.kind === "network" ? OFFLINE : answer.kind === "error" ? answer.message : null;

const numberOf = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** How long a code can be typed and when the next one may be asked for, as the answer to its request says it. */
const timesOf = (body: Readonly<Record<string, unknown>>) => ({
  expiresInSeconds: numberOf(body["expiresInSeconds"], 300),
  resendAfterSeconds: numberOf(body["resendAfterSeconds"], 60),
});

export type CodeInput = Readonly<{
  channel: Channel;
  value: string;
  lang: Language;
  versions: SignupAcceptance;
  previous?: string;
}>;

/** The code request's body; `previous` only when there is an earlier challenge to end. */
export const codeBody = (input: CodeInput) => ({
  channel: input.channel,
  value: input.value,
  lang: input.lang,
  accept: input.versions,
  ...(input.previous === undefined ? {} : { previous: input.previous }),
});

/** Asks for a code (FR-106); the versions the person just accepted travel with it (FR-1705). */
export async function requestCode(deps: SignInDeps, input: CodeInput): Promise<SignInEvent> {
  const answer = await deps.client.request({
    method: "POST",
    path: "/v1/auth/code",
    body: codeBody(input),
  });
  const now = () => deps.now();
  return codeSentOf(answer, input, now) ?? codeRefusal(answer, now);
}

/** A refusal that only asks for a moment: the time from which the server takes the next request; else undefined. */
function waitOf(answer: ApiResult, now: () => number): SignInEvent | undefined {
  if (answer.kind !== "error" || answer.status !== 429) {
    return undefined;
  }
  const seconds = numberOf(answer.details["retryAfterSeconds"], 0);
  return seconds > 0 ? { type: "asked_to_wait", until: now() + seconds * 1000 } : undefined;
}

/** A sent code's event, the clock read only then; undefined for any other answer. */
export function codeSentOf(
  answer: ApiResult,
  input: CodeInput,
  now: () => number,
): SignInEvent | undefined {
  if (
    answer.kind !== "ok" ||
    !isRecord(answer.body) ||
    typeof answer.body["challengeToken"] !== "string"
  ) {
    return undefined;
  }
  return {
    type: "code_sent",
    contact: input.value,
    challengeToken: answer.body["challengeToken"],
    now: now(),
    ...timesOf(answer.body),
    emailFallbackAfterSeconds:
      input.channel === "phone" ? numberOf(answer.body["emailFallbackAfterSeconds"], 30) : null,
  };
}

/** A code request that sent no code: new terms to accept, a moment to wait, or a refusal in the API's words. */
export function codeRefusal(answer: ApiResult, now: () => number): SignInEvent {
  // The terms changed since the screen loaded them: show the new versions; retrying with the old ones never works.
  if (answer.kind === "error" && answer.code === "acceptance_required") {
    return {
      type: "versions_changed",
      versions: versionsFrom(answer.details["documents"]),
      problem: MESSAGES["signIn.versionsChanged"],
    };
  }
  return (
    waitOf(answer, now) ?? {
      type: "refused",
      problem: problemOf(answer),
      offerEmail: answer.kind === "error" && answer.details["emailOffered"] === true,
    }
  );
}

/** Sends a new code for the same challenge, after its wait. */
export async function resendCode(
  deps: SignInDeps,
  input: Readonly<{ challengeToken: string; lang: Language }>,
): Promise<SignInEvent> {
  const answer = await deps.client.request({
    method: "POST",
    path: "/v1/auth/resend",
    body: input,
  });
  if (answer.kind === "ok" && isRecord(answer.body)) {
    return { type: "resent", now: deps.now(), ...timesOf(answer.body) };
  }
  // An ended code, or one that was sent as often as it may be: the way on is a new request.
  if (answer.kind === "error" && (answer.status === 410 || answer.code === "resend_limit")) {
    return { type: "expired", problem: answer.message };
  }
  return waitOf(answer, () => deps.now()) ?? { type: "refused", problem: problemOf(answer) };
}

/** Checks the code: a returning player is signed in; a new contact goes on to the profile step. */
export async function verifyCode(
  deps: SignInDeps,
  input: Readonly<{ challengeToken: string; code: string }>,
): Promise<SignInEvent> {
  const answer = await deps.client.request({
    method: "POST",
    path: "/v1/auth/verify",
    body: await withDevice(deps, input),
  });
  // The session reads the answer: tokens on a phone, `signedIn: true` on the web (ADR-818).
  if (answer.kind === "ok" && (await deps.session.start(answer.body))) {
    return { type: "signed_in" };
  }
  if (
    answer.kind === "ok" &&
    isRecord(answer.body) &&
    typeof answer.body["signupToken"] === "string"
  ) {
    return { type: "new_player", signupToken: answer.body["signupToken"] };
  }
  return answer.kind === "error"
    ? verifyRefusal(answer)
    : { type: "refused", problem: problemOf(answer) };
}

/** A banned account's notice (T-705): the reason code and the appeal address, as far as the answer carries them. */
function banNoticeOf(details: Readonly<Record<string, unknown>>): BanNotice {
  const { reason, appealEmail } = details;
  return {
    reason: typeof reason === "string" ? reason : null,
    appealEmail: typeof appealEmail === "string" ? appealEmail : "",
  };
}

/** What a refused code means: a wrong code, an ended one, a banned account, or another refusal in the API's words. */
function verifyRefusal(answer: Extract<ApiResult, { kind: "error" }>): SignInEvent {
  const refusal = codeRefusalOf(answer);
  // After its last try the API only says "wrong", and nobody can type that code again.
  if (refusal === "over") {
    return { type: "expired", problem: answer.status === 410 ? answer.message : CODE_OVER };
  }
  if (refusal !== null) {
    return { type: "wrong_code", ...refusal };
  }
  if (answer.code === "account_banned") {
    return { type: "banned", notice: banNoticeOf(answer.details) };
  }
  return { type: "refused", problem: answer.message };
}

/** The id of the player an answer signed in, when it names one. */
function playerIn(body: unknown): string | undefined {
  const player = isRecord(body) ? body["player"] : undefined;
  return isRecord(player) && typeof player["id"] === "string" ? player["id"] : undefined;
}

const ABOUT_THE_NAME: ReadonlySet<string> = new Set([
  "invalid_username",
  "username_blocked",
  "username_taken",
]);

/** Why a profile was not taken, and whether its name is the reason. */
function profileRefusal(answer: ApiResult): SignInEvent {
  const refused = { type: "refused", problem: problemOf(answer) } as const;
  if (answer.kind !== "error" || !ABOUT_THE_NAME.has(answer.code)) return refused;
  const named = { ...refused, aboutName: true };
  return answer.code === "username_taken" ? { ...named, nameTaken: true } : named;
}

/**
 * The profile step for a new player (T-109): username, birth year and avatar; success signs them in. The question about
 * offers waits for the next launch: it is noted here, so no screen can forget it.
 */
export async function signUp(
  deps: SignInDeps,
  input: Readonly<{ signupToken: string; username: string; birthYear: number; avatar: string }>,
): Promise<SignInEvent> {
  const answer = await deps.client.request({
    method: "POST",
    path: "/v1/auth/signup",
    body: await withDevice(deps, input),
  });
  // The session reads the answer: tokens on a phone, `signedIn: true` on the web (ADR-818).
  if (answer.kind === "ok" && (await deps.session.start(answer.body))) {
    const made = playerIn(answer.body);
    if (made !== undefined) askNoMoreThisRun(made);
    return { type: "signed_in" };
  }
  if (answer.kind === "error" && answer.code === "signup_expired") {
    return { type: "expired", problem: answer.message };
  }
  return profileRefusal(answer);
}
