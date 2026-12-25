"use client";

import type { Language } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { useRefusal, type OwnWords } from "#src/components/organizer/use-refusal.ts";
import { useFocusBack } from "#src/lib/use-focus-back.ts";
import { keyedRequest, lastingKey, useRequestKey } from "#src/lib/use-request-key.ts";

/** What a decision about a waiting request asks of the API, under the event's address. */
export type Decision = Readonly<{
  method: "POST" | "PUT" | "PATCH";
  path: string;
  payload: object;
}>;

type Held = Readonly<{ about: string; busy: boolean; says: string | null }>;

/**
 * One decision about something that waits. The same press after a dropped answer is the same request, so nothing is
 * decided twice, and what a POST makes is not made twice either when its drawer was closed in between; a refusal is said
 * and the form stays as it is. Once the server has taken it, `busy` stays on and `done` hears what to say about it: after
 * the drawing in which the form has nothing unsaved any more, so a drawer around it closes without asking. `about` is the
 * item's id: a drawer that turns to the next one starts over. `own` are the form's own words for a refusal.
 */
export function useDecision(
  language: Language,
  api: string,
  done: (says: string) => void,
  about = "",
  own?: OwnWords,
) {
  const refuse = useRefusal(language, own);
  const keys = useRequestKey();
  const [held, setHeld] = useState<Held>({ about, busy: false, says: null });
  const { busy, says } = held.about === about ? held : { busy: false, says: null };
  const pressed = useFocusBack(busy);
  const tell = useRef(done);
  useEffect(() => {
    tell.current = done;
  });
  useEffect(() => {
    if (says !== null) {
      tell.current(says);
    }
  }, [says, about]);
  /** `words` is what `done` hears: a text, or what the server's answer makes of it. */
  const decide = async (
    decision: Decision,
    words: string | ((answer: unknown) => string),
  ): Promise<boolean> => {
    pressed();
    setHeld({ about, busy: true, says: null });
    const path = `${api}${decision.path}`;
    const result = await keyedRequest(
      decision.method === "POST" ? lastingKey(path) : keys,
      JSON.stringify([path, decision.payload]),
      { ...decision, path },
    );
    if (!result.ok) {
      setHeld({ about, busy: false, says: null });
      refuse(result, "sent");
      return false;
    }
    const after = typeof words === "string" ? words : words(result.body);
    setHeld({ about, busy: true, says: after });
    return true;
  };
  return { busy, taken: says !== null, decide };
}
