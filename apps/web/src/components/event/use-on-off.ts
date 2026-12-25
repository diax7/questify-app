"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { useChange } from "#src/components/organizer/use-change.ts";
import type { Confirmation } from "#src/components/useConfirmation.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** One switch of the event: where it is saved, and what turning it off asks and says. */
type OnOff = Readonly<{
  path: string;
  /** What the server last said. */
  now: boolean;
  payload: (on: boolean) => object;
  /** Asked before it is turned off; null when nobody loses anything. */
  question: Omit<Confirmation, "run"> | null;
  /** What to say once it is off in place of "Saved"; null for just that. */
  saysOff?: (() => Promise<string | null>) | undefined;
}>;

/**
 * A switch that is saved at once. It stands where it was put and goes back when the server refuses. What was not asked
 * about can be taken back from its message.
 */
export function useOnOff(
  {
    language,
    api,
    ask,
  }: Readonly<{
    language: Language;
    api: string;
    ask: (question: Confirmation) => void;
  }>,
  { path, now, payload, question, saysOff }: OnOff,
) {
  const { busy, send } = useChange(language, api);
  const { saved, say } = useToast();
  const [put, setPut] = useState<boolean | null>(null);
  // A read that was asked before the last press may answer while that press is being saved: it says nothing about it.
  const [read, setRead] = useState(now);
  if (read !== now) {
    setRead(now);
    if (!busy) {
      setPut(null);
    }
  }
  const save = async (next: boolean, undo?: () => void): Promise<void> => {
    setPut(next);
    if ((await send({ method: "PUT", path, payload: payload(next) })) === null) {
      setPut(null);
      return;
    }
    const says = next || saysOff === undefined ? null : await saysOff();
    if (says === null) {
      saved(undo);
    } else {
      say(says, undo);
    }
  };
  const flip = (next: boolean): void => {
    if (next || question === null) {
      void save(next, () => void save(!next));
    } else {
      ask({ ...question, run: () => save(false) });
    }
  };
  return { on: put ?? now, busy, flip };
}
