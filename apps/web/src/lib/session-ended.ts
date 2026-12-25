import { isRecord } from "#src/lib/is-record.ts";

/** Fired on the window when the API has answered that nobody is signed in any more. */
const ENDED = "questify:session-ended";

/** The API's codes for that. Other 401 answers refuse a password, a code or a device while the session lives on. */
const CODES: ReadonlySet<unknown> = new Set(["unauthenticated", "session_expired"]);

export const saysEnded = (status: number, body: unknown): boolean =>
  status === 401 && isRecord(body) && CODES.has(body["code"]);

/**
 * Every call that reads the API's answer passes it here; the shell does the rest (`ui/SessionGate.tsx`). `byTimer`: the
 * page asked by itself, not because of anything the person did.
 */
export function noticeEnded(status: number, body: unknown, byTimer = false): void {
  if (typeof window !== "undefined" && saysEnded(status, body)) {
    window.dispatchEvent(new CustomEvent<boolean>(ENDED, { detail: byTimer }));
  }
}

/** Hears that the session is over, and whether a timer of the page found out. Returns the way to stop. */
export function onEnded(heard: (byTimer: boolean) => void): () => void {
  const listen = (event: Event) => heard((event as CustomEvent<boolean>).detail);
  window.addEventListener(ENDED, listen);
  return () => window.removeEventListener(ENDED, listen);
}
