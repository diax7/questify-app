import { PREVIEW_REFUSAL, previewRefusalOf, type PreviewAnswers } from "@questify/shared";
import type { Live } from "#src/preview/live.ts";

const answer = (
  { status, body }: Readonly<{ status: number; body: unknown }>,
  headers: Readonly<Record<string, string>> = {},
): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

/** The answer to `work`, unless the caller gives up first: its own time limit still holds in a preview. */
function orGivenUp<T>(work: Promise<T>, signal: AbortSignal | null | undefined): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(new Error("The call was given up."));
    if (signal?.aborted) stop();
    signal?.addEventListener("abort", stop);
    work.then(resolve, reject);
  });
}

type Asked = Readonly<{
  method: string;
  address: string;
  signal: AbortSignal | null | undefined;
}>;

/** What a call asks for, whether it hands over a finished request or an address with its options. */
function askedOf(input: Parameters<typeof fetch>[0], init?: RequestInit): Asked {
  const request =
    typeof input === "object" && "url" in input
      ? input
      : { url: String(input), method: "GET", signal: undefined };
  return {
    method: init?.method ?? request.method,
    address: request.url,
    signal: init?.signal ?? request.signal,
  };
}

/** What the dashboard has sent. */
export type AnswerBook = Readonly<{
  /** The latest of it; the first question waits for the first. */
  answers: () => Promise<PreviewAnswers>;
  /** The one after that. */
  next: () => Promise<PreviewAnswers>;
  /** Whether whoever asks right now does so because something in it has changed, and not because a screen opens. */
  lookingAgain: () => boolean;
  /** What the server says beside its answer at this address. */
  headers: Live["headers"];
}>;

/** An organizer's picture at the event's image door. */
const PICTURE = /^\/v1\/events\/[^/]+\/images\/[^/]+$/;
/** Less than the app gives any read, or a picture that never comes would be a lost connection to it. */
const PICTURE_LIMIT_MS = 5_000;
/** A change is drawn within this. */
const CHANGE_MS = 300;

/** The answers as soon as they say what is waited for, or as they are after `limitMs`. */
async function until(
  says: (given: PreviewAnswers) => boolean,
  limitMs: number,
  book: AnswerBook,
): Promise<PreviewAnswers> {
  const limit = new Promise<"late">((resolve) => setTimeout(() => resolve("late"), limitMs));
  let given = await book.answers();
  while (!says(given)) {
    const more = await Promise.race([book.next(), limit]);
    if (more === "late") break;
    given = more;
  }
  return given;
}

/** What the dashboard sent for this address, with its query or without; null is its word for what is not there. */
function givenTo({ pathname, search }: URL, given: PreviewAnswers) {
  const known = [pathname + search, pathname].find((name) => Object.hasOwn(given, name));
  const body = known === undefined ? null : given[known];
  return body === null ? previewRefusalOf(pathname) : { status: 200, body };
}

/**
 * The answers for one address. A picture's link comes a moment after the words that name the picture, so the app waits for
 * it as it would for a server, instead of drawing its own art first and then the organizer's. And one edit makes the app
 * ask for everything on its screen again, though it changes one answer or two: those come at once, and what is the `same`
 * as before a little later, or the app would draw all of it anew before the edit is seen.
 */
function answersAt(url: URL, same: string | undefined, book: AnswerBook): Promise<PreviewAnswers> {
  if (PICTURE.test(url.pathname)) {
    return until((given) => Object.hasOwn(given, url.pathname), PICTURE_LIMIT_MS, book);
  }
  return until((given) => JSON.stringify(givenTo(url, given)) !== same, CHANGE_MS, book);
}

/**
 * Every call of the app in a preview. A read is answered from what the dashboard sent and waits for the first of it; what
 * was not sent is not there, or closed with its feature. Anything else, whatever it asks, is refused here and never leaves
 * the page: nobody can act for a player from a preview.
 */
export function previewFetch(book: AnswerBook): typeof fetch {
  /** What each address was told last. */
  const last = new Map<string, string>();
  return async (input, init) => {
    const { method, address, signal } = askedOf(input, init);
    if (method.toUpperCase() !== "GET") return answer(PREVIEW_REFUSAL);
    const url = new URL(address, "https://preview.invalid");
    const same = book.lookingAgain() ? last.get(url.href) : undefined;
    const told = givenTo(url, await orGivenUp(answersAt(url, same, book), signal));
    last.set(url.href, JSON.stringify(told));
    return answer(told, book.headers(url.pathname));
  };
}
