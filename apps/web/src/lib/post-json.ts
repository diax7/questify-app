import { caughtUp, fellBehind } from "#src/lib/behind.ts";
import { noticeEnded } from "#src/lib/session-ended.ts";

/** `status` is the HTTP status, 0 for a dropped connection; it is absent only on results built by hand in tests. */
export type PostResult =
  | Readonly<{ ok: true; body: unknown; status?: number }>
  | Readonly<{ ok: false; body: unknown; status?: number }>;

/**
 * Whether a failed call may be retried as the same request (a dropped connection or a server fault, where the first
 * try may have been applied): its Idempotency-Key is kept. Any other answer, a refusal included, is final, so a
 * retry after it is a new request with a new key.
 */
export function isTransientFailure(result: PostResult): boolean {
  return !result.ok && (result.status === undefined || result.status === 0 || result.status >= 500);
}

/** Whether the server has said no, for good: neither a dropped call nor one that is asked to wait. */
export const isRefusal = (result: PostResult): boolean =>
  !result.ok && !isTransientFailure(result) && result.status !== 429;

/** Posts JSON to the API through the same-origin forwarder. A dropped connection comes back as not ok, no body. */
export function postJson(path: string, payload: unknown): Promise<PostResult> {
  return requestJson("POST", path, payload);
}

/** Every outside call has a timeout (rules.md): a call that is not answered in this long reads as a dropped connection. */
export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
/** An export file is written while its rows are read; the forwarder allows it 180 s, so the browser waits a little more. */
export const EXPORT_REQUEST_TIMEOUT_MS = 200_000;
/** A change-set apply claims its set for 5 minutes in the API and the forwarder allows it 300 s; the browser waits longer. */
export const APPLY_REQUEST_TIMEOUT_MS = 330_000;

export type RequestOptions = Readonly<{
  timeoutMs?: number;
  /** What the browser may answer from its own store, as in `fetch`. */
  cache?: RequestCache;
}>;

const BACKGROUND = "x-questify-background";

/**
 * The header a page's own timer sends with its reads. The API answers it like any other read, but it never renews the
 * session, so a tab nobody looks at still signs out (CP12). A timer that has the server draw the page again
 * (`useReadAgain`, an event's start and end) cannot send it: it stops after five minutes, or once the event has moved on.
 */
export const FROM_A_TIMER = { [BACKGROUND]: "1" } as const;

/** Fired on the window when the API has taken a change: what stands around the page (the menu's numbers) reads again. */
const CHANGED = "questify:changed";
export type Changed = Readonly<{ method: string; path: string }>;

function tellChanged(taken: boolean, method: string, path: string): void {
  if (taken && method !== "GET" && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<Changed>(CHANGED, { detail: { method, path } }));
  }
}

/**
 * A change is on its way: whatever opens meanwhile waits for it, and then for the reads that hear of it. Returns what ends
 * that. A file or a set of changes that takes minutes holds nothing up.
 */
function changeBegins(method: string, timeoutMs: number): () => void {
  if (method === "GET" || timeoutMs > DEFAULT_REQUEST_TIMEOUT_MS) {
    return () => undefined;
  }
  const change = {};
  const waiting: (() => void)[] = [];
  fellBehind(change, () => new Promise<void>((go) => waiting.push(go)));
  return () => {
    caughtUp(change);
    waiting.forEach((go) => go());
  };
}

/** Hears every change this page's calls make. Returns the way to stop. */
export function onChanged(heard: (change: Changed) => void): () => void {
  const listen = (event: Event) => heard((event as CustomEvent<Changed>).detail);
  window.addEventListener(CHANGED, listen);
  return () => window.removeEventListener(CHANGED, listen);
}

/** Lets the API count what was just answered, and answers given one after another share one read. */
const SETTLE_MS = 400;

/**
 * Runs `read` a moment after something under this address was changed, and `atOnce` the moment it was. Returns the way
 * to stop.
 */
export function afterChanges(under: string, read: () => void, atOnce?: () => void): () => void {
  let soon: ReturnType<typeof setTimeout> | undefined;
  const stop = onChanged(({ path }) => {
    if (path.startsWith(under)) {
      atOnce?.();
      clearTimeout(soon);
      soon = setTimeout(read, SETTLE_MS);
    }
  });
  return () => {
    clearTimeout(soon);
    stop();
  };
}

/**
 * Calls the API through the same-origin forwarder with any method. A dropped connection, or no answer within
 * `options.timeoutMs` (30 s unless the call says more), comes back as not ok, status 0, no body; an empty answer (204)
 * as ok with no body.
 */
export async function requestJson(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  payload?: unknown,
  headers: Readonly<Record<string, string>> = {},
  options: RequestOptions = {},
): Promise<PostResult> {
  const { timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS, ...how } = options;
  // A timer of our own over the headers and the body: a stalled body must not hold the screen either.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const changeEnds = changeBegins(method, timeoutMs);
  try {
    const response = await fetch(path, {
      ...how,
      method,
      headers: payload === undefined ? headers : { "content-type": "application/json", ...headers },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
      signal: controller.signal,
    });
    const body: unknown = await response.json().catch(() => undefined);
    if (controller.signal.aborted) {
      return { ok: false, body: undefined, status: 0 };
    }
    tellChanged(response.ok, method, path);
    noticeEnded(response.status, body, BACKGROUND in headers);
    return { ok: response.ok, body, status: response.status };
  } catch {
    return { ok: false, body: undefined, status: 0 };
  } finally {
    clearTimeout(timer);
    changeEnds();
  }
}
