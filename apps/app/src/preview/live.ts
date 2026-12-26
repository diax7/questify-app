import type { PreviewAnswers } from "@questify/shared";

/** Where the app asks for what is live in the event. */
const LIVE = /^\/v1\/events\/[^/]+\/live$/;

/** One clock that runs on is never this far from where it is expected. */
const LEAP_MS = 60_000;

/** What was heard last: what is live, and the time that was named with it, at which moment of this page's own clock. */
type Heard = Readonly<{ what: string; time: number; at: number }>;

function heardIn(answers: PreviewAnswers): Heard | undefined {
  const live = Object.entries(answers).find(([path]) => LIVE.test(path))?.[1];
  if (typeof live !== "object" || live === null) return undefined;
  const { serverNow, ...what } = live as Readonly<Record<string, unknown>>;
  return { what: JSON.stringify(what), time: Date.parse(String(serverNow)), at: Date.now() };
}

/**
 * What is live on the phone, and its time. The server names its own time with every such answer, and the app counts with
 * that: here it is the moment the dashboard shows the event at, and it runs on from there.
 */
export function createLive() {
  let heard: Heard | undefined;
  return {
    /** Takes what the dashboard sent. True for news: the app asks for it by the clock and would show it seconds later. */
    hear: (answers: PreviewAnswers): boolean => {
      const [before, next] = [heard, heardIn(answers)];
      if (before === undefined || next === undefined) {
        heard = next;
        return false;
      }
      const passed = next.at - before.at;
      const leaps =
        next.time !== before.time && Math.abs(next.time - before.time - passed) > LEAP_MS;
      heard = leaps ? next : { ...before, what: next.what };
      return leaps || next.what !== before.what;
    },
    /** What the server says beside an answer: its time, with what is live. */
    headers: (path: string): Readonly<Record<string, string>> => {
      if (heard === undefined || !LIVE.test(path)) return {};
      return { "server-now": new Date(heard.time + Date.now() - heard.at).toISOString() };
    },
  };
}

export type Live = ReturnType<typeof createLive>;
