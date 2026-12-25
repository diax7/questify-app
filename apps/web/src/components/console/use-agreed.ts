"use client";

import type { Language } from "@questify/shared";
import { useRef, type ReactNode } from "react";
import type { OwnWords } from "#src/components/organizer/use-refusal.ts";
import { useConfirmation, type Confirmation } from "#src/components/useConfirmation.tsx";

/** Turns the API's answer into the question it stands for; undefined for any other refusal. */
export type Question = (body: unknown) => Omit<Confirmation, "run"> | undefined;

/** A change as it is sent: first without the yes, then with it. */
type Sends = (agreed: boolean) => Promise<unknown>;

/**
 * A change that the API holds back until somebody has agreed to what it does to players (409 `confirmation_required`).
 * `start` sends it. When it is held back, its `question` is asked in place of a message, and a yes sends it once more.
 * Give `own` to the hook that sends (`useSaving`, `useChange`), and draw `dialog` once.
 */
export function useAgreed(language: Language): Readonly<{
  own: OwnWords;
  start: (question: Question, sends: Sends) => Promise<unknown>;
  dialog: ReactNode;
}> {
  const { ask, dialog } = useConfirmation(language);
  const last = useRef<Readonly<{ question: Question; sends: Sends }> | null>(null);
  return {
    dialog,
    start: (question, sends) => {
      last.current = { question, sends };
      return sends(false);
    },
    own: (body) => {
      const held = last.current;
      const asks = held?.question(body);
      if (held === null || asks === undefined) {
        return undefined;
      }
      ask({ ...asks, run: () => held.sends(true) });
      return null;
    },
  };
}
