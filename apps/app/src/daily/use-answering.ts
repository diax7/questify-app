import type { DailyChallenge } from "@questify/shared";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { postAnswer } from "#src/daily/daily-api.ts";
import { stepAfterMove, type MoveNotice } from "#src/daily/daily-flow.ts";
import { withAnswer } from "#src/daily/daily-state.ts";
import { useAfterFinish, type DailyRead } from "#src/daily/use-daily.ts";
import type { LevelUp } from "#src/questify/level.ts";

export type Question = DailyChallenge["questions"][number];

export type Answering = Readonly<{
  /** The place of the question the page stays at: its answer is with the server, or is being looked at. */
  pending: number | null;
  /** The choice that is with the server. */
  sent: number | null;
  notice: MoveNotice | null;
  levelUp: LevelUp | null;
  choose: (question: Question, choice: number) => Promise<void>;
  next: () => void;
}>;

/** Answering, the look at what was right, and what each answer of the server does. */
export function useAnswering(read: DailyRead, challenge: DailyChallenge): Answering {
  const afterFinish = useAfterFinish();
  const [held, setHeld] = useState<Readonly<{ challenge: number; position: number }> | null>(null);
  const [sent, setSent] = useState<number | null>(null);
  const [notice, setNotice] = useState<MoveNotice | null>(null);
  const [levelUp, setLevelUp] = useState<LevelUp | null>(null);
  const choose = async (question: Question, choice: number) => {
    if (sent !== null) return;
    setSent(choice);
    setNotice(null);
    // From here on, so that a read which knows the answer before its reply is here turns no page.
    setHeld({ challenge: challenge.id, position: question.position });
    const outcome = await postAnswer(api.session, {
      challengeId: challenge.id,
      questionId: question.id,
      position: question.position,
      choice,
    });
    const step = stepAfterMove(outcome, "challenge");
    if (step.leave) {
      router.replace("/home");
      return;
    }
    if (outcome.kind === "ok") {
      const { reply } = outcome;
      read.update((current) =>
        current.challenge === null
          ? current
          : { ...current, challenge: withAnswer(current.challenge, reply) },
      );
      if (reply.finished !== null) {
        setLevelUp(reply.levelUp);
        afterFinish();
      }
    } else setHeld(null);
    setNotice(step.notice);
    if (step.reread) await read.load();
    setSent(null);
  };
  return {
    // The next challenge begins at its own first question.
    pending: held?.challenge === challenge.id ? held.position : null,
    sent,
    notice,
    levelUp,
    choose,
    next: useCallback(() => setHeld(null), []),
  };
}
