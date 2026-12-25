import type { Language } from "@questify/shared";
import type { KeptKey } from "#src/api/kept-key.ts";
import { problemOf } from "#src/api/problem.ts";
import type { AuthedResult, Session } from "#src/api/session.ts";
import type { ContactEvent } from "#src/account/contact-flow.ts";
import type { Channel } from "#src/auth/sign-in-flow.ts";
import { CODE_OVER, codeRefusalOf } from "#src/account/attempts-left.ts";

export type ContactDeps = Readonly<{
  session: Pick<Session, "request">;
  now: () => number;
  /** A code whose answer was lost goes out again with its key: the change it made is then said, not refused. */
  keys: KeptKey;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** Asks for a code to the new phone or email (`POST /v1/me/contact/code`); a resend is the same request again. */
export async function requestContactCode(
  deps: ContactDeps,
  input: Readonly<{ channel: Channel; value: string; lang: Language }>,
): Promise<ContactEvent> {
  const answer = await deps.session.request({
    method: "POST",
    path: "/v1/me/contact/code",
    body: input,
  });
  if (
    answer.kind === "ok" &&
    isRecord(answer.body) &&
    typeof answer.body["challengeToken"] === "string"
  ) {
    return {
      type: "code_sent",
      contact: input.value,
      challengeToken: answer.body["challengeToken"],
      now: deps.now(),
    };
  }
  return { type: "refused", problem: problemOf(answer) };
}

/** Checks the code (`POST /v1/me/contact/verify`); only a right code puts the new value on the account. */
export async function verifyContactCode(
  deps: ContactDeps,
  input: Readonly<{ challengeToken: string; code: string; lang: Language }>,
): Promise<ContactEvent> {
  const answer = await deps.session.request({
    method: "POST",
    path: "/v1/me/contact/verify",
    headers: { "idempotency-key": deps.keys.of(JSON.stringify(input)) },
    body: input,
  });
  if (answer.kind === "ok") {
    deps.keys.done();
    return { type: "changed" };
  }
  return contactFailureOf(answer) ?? { type: "refused", problem: problemOf(answer) };
}

/** A wrong code, or a code that is over or a value another account took; null for any other answer. */
export function contactFailureOf(answer: AuthedResult): ContactEvent | null {
  if (answer.kind === "error" && answer.code === "contact_in_use") {
    return { type: "start_again", problem: answer.message };
  }
  const refusal = codeRefusalOf(answer);
  if (refusal === null) return null;
  return refusal === "over"
    ? { type: "start_again", problem: CODE_OVER }
    : { type: "wrong_code", ...refusal };
}
