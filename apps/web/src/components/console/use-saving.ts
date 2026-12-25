"use client";

import type { Language } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { useChange, type Change } from "#src/components/organizer/use-change.ts";
import { useRefusal, type OwnWords } from "#src/components/organizer/use-refusal.ts";
import { requestJson, type PostResult } from "#src/lib/post-json.ts";
import { useFocusBack } from "#src/lib/use-focus-back.ts";
import { useToast } from "#src/ui/Toast.tsx";

/**
 * What one press sends: the calls, or how to work them out from what holds by now (`useReadNow`), which is only read
 * once the button is pressed. Null when there is nothing to send after all: the reason has been said then.
 */
export type Calls = readonly Change[] | (() => Promise<readonly Change[] | null>);

/** How a press went: `all` when nothing is left to send, `taken` how many calls the API took, `last` its last answer. */
export type Sent = Readonly<{ all: boolean; taken: number; last: PostResult | null }>;

/**
 * Several changes as one press, for a page that stays open: one after the other, and it stops at the first one that is
 * refused. `busy` lasts until `after` is through, so that nothing is pressed while the page still shows what was before.
 */
export function useCalls(
  language: Language,
  own?: OwnWords,
): Readonly<{
  busy: boolean;
  run: (calls: Calls, after?: (sent: Sent) => Promise<void> | void) => Promise<Sent>;
}> {
  const { send } = useChange(language, "", own);
  const [busy, setBusy] = useState(false);
  const pressed = useFocusBack(busy);
  const sendAll = async (calls: readonly Change[]): Promise<Sent> => {
    let last: PostResult | null = null;
    for (const [taken, call] of calls.entries()) {
      // One after the other: the next is only asked once the one before it was taken.
      // oxlint-disable-next-line no-await-in-loop
      const answer = await send(call);
      if (answer === null) {
        return { all: false, taken, last };
      }
      last = answer;
    }
    return { all: true, taken: calls.length, last };
  };
  const run = async (calls: Calls, after?: (sent: Sent) => Promise<void> | void): Promise<Sent> => {
    pressed();
    setBusy(true);
    const asked = typeof calls === "function" ? await calls() : calls;
    const sent = asked === null ? { all: false, taken: 0, last: null } : await sendAll(asked);
    await after?.(sent);
    setBusy(false);
    return sent;
  };
  return { busy, run };
}

/**
 * What a drawer's form sends, in one call or several. Once the API has all of it, `taken` is on, so the form has nothing
 * unsaved any more, and it stays busy; `done` hears that after the drawing, and may close the drawer without a question.
 */
export function useSaving(
  language: Language,
  done: (last: PostResult | null) => void,
  own?: OwnWords,
): Readonly<{
  busy: boolean;
  taken: boolean;
  /** Resolves to how many of the calls the API took: it stops at the first one that is refused. */
  save: (calls: Calls) => Promise<number>;
}> {
  const { busy, run } = useCalls(language, own);
  const [end, setEnd] = useState<Sent | null>(null);
  const tell = useRef(done);
  useEffect(() => {
    tell.current = done;
  });
  useEffect(() => {
    if (end !== null) {
      tell.current(end.last);
    }
  }, [end]);
  const save = async (calls: Calls): Promise<number> => {
    const { taken } = await run(calls, (sent) => (sent.all ? setEnd(sent) : undefined));
    return taken;
  };
  return { busy: busy || end !== null, taken: end !== null, save };
}

/**
 * One read a button asks for, for what is made of it next: how things stand by now, right before a change that would
 * otherwise undo what a colleague did since this page was drawn, or what somebody named by a code. Gives undefined when
 * it cannot be read, and has said why, in the form's `own` words where it has some. Whoever closed the form meanwhile is
 * told nothing, and nothing is sent for them.
 */
export function useReadNow(
  language: Language,
  own?: OwnWords,
): <T>(path: string, read: (body: unknown) => T | undefined) => Promise<T | undefined> {
  const refuse = useRefusal(language, own);
  const { failed } = useToast();
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return async (path, read) => {
    const answer = await requestJson("GET", path);
    if (!here.current) {
      return undefined;
    }
    if (!answer.ok) {
      refuse(answer);
      return undefined;
    }
    const value = read(answer.body);
    if (value === undefined) {
      failed();
    }
    return value;
  };
}
