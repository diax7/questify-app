import { api, keyValueStore } from "#src/api/app-session.ts";
import { onReturn } from "#src/api/use-fresh.ts";
import { createFinishedRounds } from "#src/event/finished-rounds.ts";
import { issuedRounds, sendGameResult } from "#src/event/games.ts";
import { keptRounds } from "#src/event/kept-rounds.ts";
import { answers } from "#src/event/my-answers.ts";

/** This phone's finished rounds, one place for the whole app: they are sent wherever the player is. */
export const finishedRounds = createFinishedRounds({
  send: (result) => sendGameResult(api.session, result),
  onReturn,
  kept: keptRounds(keyValueStore),
});

/** At sign-out: a round belongs to the person it was issued to, begun or not, and what was written to its writer. */
export function emptyRounds(): void {
  issuedRounds.clear();
  finishedRounds.empty();
  answers.empty();
}
