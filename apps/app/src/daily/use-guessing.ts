import { WORD_LENGTH, type DailyLanguage, type DailyWordGame } from "@questify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { api } from "#src/api/app-session.ts";
import { postGuess } from "#src/daily/daily-api.ts";
import { stepAfterMove, type MoveNotice } from "#src/daily/daily-flow.ts";
import {
  lettersIn,
  nextAttempt,
  withGuess,
  wordIdFor,
  type Typing,
  type WordRow,
} from "#src/daily/daily-state.ts";
import { useAfterFinish, type DailyRead } from "#src/daily/use-daily.ts";
import type { LevelUp } from "#src/questify/level.ts";

export type Guessing = Readonly<{
  typed: readonly string[];
  /** The guess is with the server. */
  busy: boolean;
  /** Why the word was not taken, until the next key. */
  notice: MoveNotice | null;
  /** How often a word was not taken: the row shakes each time. */
  refusals: number;
  /** The level the last guess reached. Its card waits until the end has been seen. */
  levelUp: LevelUp | null;
  onLetter: (letter: string) => void;
  onDelete: () => void;
  onEnter: () => void;
  /** Takes everything off the row, for a word in the other language. */
  clear: () => void;
}>;

/** The letters being typed in this row, and what was not taken about them. */
function useTyping(row: WordRow) {
  const [typing, setTyping] = useState<Typing>({ ...row, letters: [] });
  const [refused, setRefused] = useState<Readonly<{ notice: MoveNotice | null; count: number }>>({
    notice: null,
    count: 0,
  });
  const tell = (notice: MoveNotice | null) =>
    setRefused(({ count }) => ({ notice, count: notice === null ? count : count + 1 }));
  const write = (change: (letters: readonly string[]) => readonly string[]) => {
    tell(null);
    setTyping((current) => ({ ...row, letters: change(lettersIn(current, row)) }));
  };
  const typed = lettersIn(typing, row);
  return { typed, write, tell, notice: refused.notice, refusals: refused.count };
}

/** Typing, sending a guess and what each answer does. */
export function useGuessing(
  read: DailyRead,
  word: DailyWordGame,
  language: DailyLanguage,
): Guessing {
  const afterFinish = useAfterFinish();
  const wordId = wordIdFor(word, language);
  const attempt = nextAttempt(word);
  const { typed, write, tell, notice, refusals } = useTyping({ wordId, attempt });
  const [busy, setBusy] = useState(false);
  const [levelUp, setLevelUp] = useState<LevelUp | null>(null);

  const send = async () => {
    if (busy || wordId === null) return;
    setBusy(true);
    tell(null);
    const outcome = await postGuess(api.session, { wordId, attempt, guess: typed.join("") });
    const step = stepAfterMove(outcome, "word");
    if (step.leave) {
      router.replace("/home");
      return;
    }
    if (outcome.kind === "ok") {
      const { reply } = outcome;
      read.update((current) =>
        current.word === null
          ? current
          : { ...current, word: withGuess(current.word, { language, wordId }, reply) },
      );
      if (reply.finished !== null) {
        setLevelUp(reply.levelUp);
        afterFinish();
      }
    }
    tell(step.notice);
    if (step.reread) await read.load();
    setBusy(false);
  };
  return {
    typed,
    busy,
    notice,
    refusals,
    levelUp,
    onLetter: (letter) =>
      write((letters) => (letters.length < WORD_LENGTH ? [...letters, letter] : letters)),
    onDelete: () => write((letters) => letters.slice(0, -1)),
    onEnter: () => {
      if (typed.length < WORD_LENGTH) tell("daily.word.refusedLength");
      else void send();
    },
    clear: () => write(() => []),
  };
}
