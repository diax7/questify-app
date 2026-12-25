import { MESSAGES, type LocalizedText } from "@questify/shared";
import type { AuthedResult } from "#src/api/session.ts";

/**
 * What a press that did not go through says: the API's own words, or why there are none. It always says something, also
 * for an answer that never reached the API (a proxy's 502) and for one that cannot be read.
 */
export function problemOf(answer: AuthedResult): LocalizedText {
  if (answer.kind === "network") return MESSAGES["signIn.offline"];
  if (answer.kind === "signed_out") return MESSAGES["signIn.sessionEnded"];
  return (answer.kind === "error" ? answer.message : null) ?? MESSAGES["error.generic"];
}
