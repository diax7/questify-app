import { createContext, useContext, useState } from "react";
import { randomUuid } from "#src/api/uuid.ts";
import type { NotNow } from "#src/event/games.ts";
import type { Refused } from "#src/event/outcome-text.ts";

/** The server did it. */
type Done = "completed" | "stamped" | "revealed" | "voted" | "quiz" | "sent" | "round";
/** It did not, or nobody can say whether it did. */
type Open = Refused["kind"] | NotNow["kind"] | "guidelines";
/** A new kind of answer has to be put on one of the two sides before anything can be sent that ends with it. */
export type Answer = Readonly<{ kind: Done | Open }>;

const DONE: ReadonlySet<Answer["kind"]> = new Set<Done>([
  "completed",
  "stamped",
  "revealed",
  "voted",
  "quiz",
  "sent",
  "round",
]);

/**
 * Sends one thing at a time: a second press while one is on its way sends nothing and gets null. `content` is what is
 * being sent, as text. It keeps its key until the server says that it was done: after a lost connection, "still at it" or
 * a server that broke off, the same content goes out with the same key, so it never counts twice. That costs nothing after
 * a refusal, because the server lets go of a key it refused (ADR-848).
 */
export function createSender(newKey: () => string, tell: (sending: boolean) => void) {
  let sending = false;
  const keys = new Map<string, string>();
  return async <A extends Answer>(
    content: string,
    call: (key: string) => Promise<A>,
  ): Promise<A | null> => {
    if (sending) return null;
    sending = true;
    tell(true);
    const key = keys.get(content) ?? newKey();
    keys.set(content, key);
    try {
      const answer = await call(key);
      if (DONE.has(answer.kind)) keys.delete(content);
      return answer;
    } finally {
      sending = false;
      tell(false);
    }
  };
}

/** What is around the place where a quest is played. */
export type SendingFrame = Readonly<{
  /** Hears of a request that runs, and stays until its answer is there. */
  tell: (sending: boolean) => void;
  /** It was paid, and its seal is being made ready: whatever sent it stays at work until that takes its place. */
  settling: boolean;
}>;

export const SendingContext = createContext<SendingFrame>({
  tell: () => undefined,
  settling: false,
});

/** Whether the seal of what was just played is on its way. */
export const useSettling = (): boolean => useContext(SendingContext).settling;

/** One quest's answers on their way to the server, one at a time (`createSender`). */
export function useSending() {
  const { tell, settling } = useContext(SendingContext);
  const [sending, setSending] = useState(false);
  const [send] = useState(() =>
    createSender(randomUuid, (on) => {
      setSending(on);
      tell(on);
    }),
  );
  return { busy: sending || settling, send };
}
