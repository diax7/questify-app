import type { LocalizedText } from "@questify/shared";
import type { AuthedResult } from "#src/api/session.ts";
import { undecided } from "#src/api/undecided.ts";

/** A refusal in the API's own words, for the screens to show as they are. */
export type Refused = Readonly<{
  kind: "refused";
  code: string;
  message: LocalizedText | null;
  /** Said before anybody looked at the call: what became of the one sent before it is still open. */
  open?: true;
}>;
export type Common = Refused | Readonly<{ kind: "network" }> | Readonly<{ kind: "signed_out" }>;
export type Removed = Readonly<{ kind: "removed" }>;

/** What any call can come to besides its own answer. A server that failed without a word is as good as one out of reach. */
export function common(answer: AuthedResult): Common {
  if (answer.kind === "error") {
    const { status, code, message } = answer;
    if (status >= 500 && message === null) return { kind: "network" };
    return { kind: "refused", code, message };
  }
  return { kind: answer.kind === "signed_out" ? "signed_out" : "network" };
}

/** What says nothing of a call that was sent before: no answer, and a session that has ended. */
const SILENT = new Set(["network", "signed_out"]);

/**
 * Whether the server has said what became of what was asked. Until it has, the same thing is asked again under the same
 * key, so it happens once.
 */
export const decided = ({ kind, open }: Readonly<{ kind: string; open?: boolean }>): boolean =>
  !SILENT.has(kind) && open !== true;

/** FR-905: a removed operator's call answers `removed`, and the screen leaves operator mode. */
export function removedOr(answer: AuthedResult): Removed | Common {
  if (answer.kind !== "error") return common(answer);
  const { status, code, message } = answer;
  if (code === "not_operator") return { kind: "removed" };
  if (!undecided(answer)) return common(answer);
  // It failed, or is still at the first try. A door that was shut has a reason to give.
  if (status >= 500 || code === "request_in_progress") return { kind: "network" };
  return { kind: "refused", code, message, open: true };
}
