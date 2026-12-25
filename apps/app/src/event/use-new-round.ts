import { useState } from "react";
import { api } from "#src/api/app-session.ts";
import type { NoRound } from "#src/event/game-words.ts";
import { issuedRounds, startGameRound, unplayedRound, type GameSheet } from "#src/event/games.ts";
import { useSending } from "#src/event/sending.ts";

/**
 * Asks for a round of a game and `open`s it. It costs an attempt, so one that was never begun is opened again, and a
 * request whose answer was lost goes out with the same key (`useSending`). `none` is why there was no round.
 */
export function useNewRound(questId: string, open: (roundId: string) => void) {
  const { busy, send } = useSending();
  const [none, setNone] = useState<NoRound | null>(null);
  const start = async (sheet: GameSheet): Promise<NoRound | null> => {
    setNone(null);
    const unplayed = unplayedRound(questId, Date.now());
    if (unplayed !== undefined) {
      open(unplayed.roundId);
      return null;
    }
    const answer = await send("round", (key) => startGameRound(api.session, questId, key));
    if (answer === null) return null;
    if (answer.kind !== "round") {
      setNone(answer);
      return answer;
    }
    const { round } = answer;
    issuedRounds.set(round.roundId, { ...round, sheet });
    open(round.roundId);
    return null;
  };
  return { busy, none, start };
}
