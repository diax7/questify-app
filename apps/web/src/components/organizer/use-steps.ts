"use client";

import type { Language } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import type { OwnWords } from "#src/components/organizer/use-refusal.ts";
import { useChange, type Change } from "#src/components/organizer/use-change.ts";
import type { PostResult } from "#src/lib/post-json.ts";

/** One call of several: the API's answer, or null when it was refused, which has been said by then. */
export type SendStep = (step: Change) => Promise<PostResult | null>;

/**
 * A form whose one button makes several calls after each other, each only once the one before it was taken: `busy` lasts
 * from the first to the last. `run` resolves to what is said when all of it is saved, or to null when something was
 * refused; what was taken by then stays saved, and the form knows not to send it again. `done` hears the words after the
 * drawing in which the form has nothing unsaved any more, so a drawer around it closes without asking.
 */
export function useSteps(
  language: Language,
  api: string,
  done: (says: string) => void,
  own?: OwnWords,
) {
  const { send } = useChange(language, api, own);
  const [running, setRunning] = useState(false);
  const [says, setSays] = useState<string | null>(null);
  const tell = useRef(done);
  useEffect(() => {
    tell.current = done;
  });
  useEffect(() => {
    if (says !== null) {
      tell.current(says);
    }
  }, [says]);
  const save = async (run: (send: SendStep) => Promise<string | null>): Promise<boolean> => {
    setRunning(true);
    const after = await run(send);
    setRunning(false);
    setSays(after);
    return after !== null;
  };
  return { busy: running || says !== null, taken: says !== null, save };
}
