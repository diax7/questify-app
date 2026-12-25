import { MESSAGES, type LocalizedText } from "@questify/shared";
import type { AuthedResult } from "#src/api/session.ts";

/** What a person reads when their code is over, on the page that sends another one. */
export const CODE_OVER: LocalizedText = MESSAGES["me.codeOver"];

/** The tries a refused code answer says are left; anything but a finite number reads as none. */
export function attemptsLeftOf(details: Readonly<Record<string, unknown>>): number {
  const left = details["attemptsLeft"];
  return typeof left === "number" && Number.isFinite(left) ? left : 0;
}

/** A code that was not right, with the tries it has left; or a code that is over: its last try, or its time (410). */
export type CodeRefusal =
  | Readonly<{ attemptsLeft: number; problem: LocalizedText | null }>
  | "over";

/** What a refused code means; null for any other answer. */
export function codeRefusalOf(answer: AuthedResult): CodeRefusal | null {
  if (answer.kind !== "error") return null;
  if (answer.status === 410) return "over";
  if (answer.code !== "invalid_code") return null;
  const attemptsLeft = attemptsLeftOf(answer.details);
  return attemptsLeft > 0 ? { attemptsLeft, problem: answer.message } : "over";
}
