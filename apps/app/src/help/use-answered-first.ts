import { useState } from "react";
import { answeredFirst, newAnswers, type MyTicket } from "#src/event/help.ts";

const NONE: ReadonlySet<string> = new Set();

/** The player's requests with the answers that are new on this visit at the top, where they stay once they are read. */
export function useAnsweredFirst(tickets: readonly MyTicket[] | null): readonly MyTicket[] | null {
  const [answers, setAnswers] = useState(NONE);
  if (tickets === null) return null;
  const now = newAnswers(answers, tickets);
  if (now !== answers) setAnswers(now);
  return answeredFirst(tickets, now);
}
