import { PREVIEW_MISSING, PREVIEW_REFUSAL, type PreviewAnswers } from "@questify/shared";

const answer = ({ status, body }: Readonly<{ status: number; body: unknown }>): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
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
}>;

/** An organizer's picture at the event's image door. */
const PICTURE = /^\/v1\/events\/[^/]+\/images\/[^/]+$/;
/** Less than the app gives any read, or a picture that never comes would be a lost connection to it. */
const PICTURE_LIMIT_MS = 5_000;

/**
 * The answers once they say something about a picture. Its link comes a moment after the words that name the picture, so
 * the app waits for it as it would for a server, instead of drawing its own art first and then the organizer's.
 */
async function withPicture(path: string, book: AnswerBook): Promise<PreviewAnswers> {
  const limit = new Promise<"late">((resolve) =>
    setTimeout(() => resolve("late"), PICTURE_LIMIT_MS),
  );
  let given = await book.answers();
  while (!Object.hasOwn(given, path)) {
    const more = await Promise.race([book.next(), limit]);
    if (more === "late") break;
    given = more;
  }
  return given;
}

/** The answer the dashboard sent for one of these addresses; null is its word for what is not there. */
function givenTo(names: readonly string[], given: PreviewAnswers): Response {
  const known = names.find((name) => Object.hasOwn(given, name));
  const body = known === undefined ? null : given[known];
  return body === null ? answer(PREVIEW_MISSING) : answer({ status: 200, body });
}

/**
 * Every call of the app in a preview. A read is answered from what the dashboard sent and waits for the first of it; what
 * was not sent is not there, as for a screen this event does not have. Anything else, whatever it asks, is refused here
 * and never leaves the page: nobody can act for a player from a preview.
 */
export function previewFetch(book: AnswerBook): typeof fetch {
  return async (input, init) => {
    const { method, address, signal } = askedOf(input, init);
    if (method.toUpperCase() !== "GET") return answer(PREVIEW_REFUSAL);
    const { pathname, search } = new URL(address, "https://preview.invalid");
    const told = PICTURE.test(pathname) ? withPicture(pathname, book) : book.answers();
    // By its address with the query, or without.
    return givenTo([pathname + search, pathname], await orGivenUp(told, signal));
  };
}
