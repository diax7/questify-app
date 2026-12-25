import type { ApiResult } from "#src/api/client.ts";
import { outdated } from "#src/api/outdated.ts";
import { reach } from "#src/api/reach.ts";

/** What the whole app learns from every answer, on a phone and in the browser alike. */
export function noteAnswer(answer: ApiResult): void {
  reach.report(answer.kind !== "network");
  outdated.report(answer);
}
