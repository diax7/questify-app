import { decodedPath } from "#src/lib/decoded-path.ts";
import {
  forwardedRequestHeaders,
  forwardedResponseHeaders,
  readCapped,
  isImageReadPath,
  refusal,
} from "#src/lib/forward-headers.ts";
import {
  authStepOf,
  clearedPlayerCookie,
  isOperatorPath,
  originRefused,
  readPlayerCookie,
  takesBearer,
  type PlayerCookie,
} from "#src/lib/player-session.ts";
import { playerStep } from "#src/lib/player-steps.ts";

/** Encoded dots, slashes and backslashes could walk a decoded path out of `/v1`. */
const ENCODED_PATH_TRICK = /%2e|%2f|%5c/i;

export type ForwardOptions = Readonly<{
  apiOrigin: string;
  timeoutMs: number;
  maxBodyBytes: number;
  /** Receives only the method, path and reason of a failure: never a body, a cookie or a query. */
  log: (fields: Readonly<Record<string, string>>) => void;
  fetchImpl?: typeof fetch;
  /** The web app's own origin (`DASHBOARD_ORIGIN`): the Origin a cookie write or a sign-in step must send (ADR-819). */
  webOrigin: string;
  /**
   * `PLAYER_WEB_SESSION`: the player cookie steps (ADR-818). Off, no player cookie is set, read or turned into a
   * bearer, and the sign-in steps pass through as before; the SECURITY.md ship gate keeps it off until P3's CSP.
   */
  playerSession: boolean;
  /**
   * True on the public host once the console has its own host (T-810d, ADR-722): `/v1/admin/*` then gets the
   * forwarder's own 404 and never reaches the API from a public page. False everywhere else, as before.
   */
  refuseConsoleApi: boolean;
}>;

const CONSOLE_API = "/v1/admin/";

/**
 * The API address for this request, or undefined when the path is not a plain `/v1/...` path, or is a console path the
 * public host does not pass on. The rules read `path`, the decoded one; the API gets the path as it was typed.
 */
function targetOf(incoming: URL, path: string, options: ForwardOptions): URL | undefined {
  if (!path.startsWith("/v1/") || ENCODED_PATH_TRICK.test(incoming.pathname)) {
    return undefined;
  }
  if (options.refuseConsoleApi && path.startsWith(CONSOLE_API)) {
    return undefined;
  }
  const target = new URL(incoming.pathname + incoming.search, options.apiOrigin);
  return target.origin === new URL(options.apiOrigin).origin && target.pathname.startsWith("/v1/")
    ? target
    : undefined;
}

/** The browser's body, capped; or the forwarder's refusal when it is too long or breaks off. */
async function bodyOf(
  request: Request,
  path: string,
  options: ForwardOptions,
): Promise<Uint8Array<ArrayBuffer> | Response | undefined> {
  if (request.body === null || request.method === "GET" || request.method === "HEAD") {
    return undefined;
  }
  let body: Uint8Array<ArrayBuffer> | undefined;
  try {
    body = await readCapped(request.body, options.maxBodyBytes);
  } catch {
    options.log({
      event: "api_forward_failed",
      method: request.method,
      path,
      reason: "body_unreadable",
    });
    return refusal("invalid_request");
  }
  return body ?? refusal("payload_too_large");
}

/** The bearer for this request: the cookie's access token, only with the switch on and only on player paths. */
const bearerOf = (cookie: PlayerCookie, path: string, options: ForwardOptions) =>
  options.playerSession && takesBearer(path) ? cookie.pair?.access : undefined;

/** The API's answer for the browser; a player cookie sent twice is cleared on the way back. */
function answerOf(
  upstream: Response,
  request: Request,
  clearCookie: boolean,
  path: string,
): Response {
  const empty = upstream.status === 204 || upstream.status === 304 || request.method === "HEAD";
  const headers = forwardedResponseHeaders(upstream.headers, path);
  // An image read's redirect whose target is not the photo bucket is answered as no image at all.
  if (isImageReadPath(path) && upstream.status === 302 && !headers.has("location")) {
    return refusal("not_found");
  }
  if (clearCookie) {
    headers.append("set-cookie", clearedPlayerCookie());
  }
  return new Response(empty ? null : upstream.body, { status: upstream.status, headers });
}

const isTimeout = (error: unknown): boolean =>
  error instanceof Error && error.name === "TimeoutError";

const READS: ReadonlySet<string> = new Set(["GET", "HEAD"]);

/**
 * Asks a read once more when its connection broke: the API may close a connection that slept in the same moment this side
 * takes it again. Only a read, and inside the same time limit: whether a write arrived is not known here, so its sender decides.
 */
const again =
  (ask: () => Promise<Response>) =>
  (error: unknown): Promise<Response> =>
    isTimeout(error) ? Promise.reject(error) : ask();

/** Passes one request to the API and its answer back, the player cookie never in either direction. */
async function passThrough(
  request: Request,
  target: URL,
  path: string,
  cookie: PlayerCookie,
  options: ForwardOptions,
): Promise<Response> {
  const body = await bodyOf(request, target.pathname, options);
  if (body instanceof Response) {
    return body;
  }
  const signal = AbortSignal.timeout(options.timeoutMs);
  const ask = (): Promise<Response> =>
    (options.fetchImpl ?? fetch)(target, {
      method: request.method,
      headers: forwardedRequestHeaders(request.headers, cookie, bearerOf(cookie, path, options)),
      ...(body === undefined ? {} : { body }),
      redirect: "manual",
      signal,
    });
  try {
    const upstream = await (READS.has(request.method) ? ask().catch(again(ask)) : ask());
    return answerOf(upstream, request, options.playerSession && cookie.duplicate, path);
  } catch (error) {
    options.log({
      event: "api_forward_failed",
      method: request.method,
      path: target.pathname,
      reason: isTimeout(error) ? "timeout" : "unreachable",
    });
    return refusal("api_unavailable");
  }
}

/**
 * Forwards one browser request to the API (same origin for the browser, so the `__Host-` cookies and
 * `SameSite=Strict` work without CORS). Never retries: sign-in steps are not safe to repeat. With the player web
 * session on, the forwarder answers the player's verify, signup, refresh and logout itself (`playerStep`) and turns
 * the player cookie into a bearer token on player paths.
 *
 * The path is decoded once, first, and every rule reads that one value (`decodedPath`).
 */
export async function forward(request: Request, options: ForwardOptions): Promise<Response> {
  const incoming = new URL(request.url);
  const path = decodedPath(incoming.pathname);
  if (path === undefined) {
    return refusal("invalid_request");
  }
  const target = targetOf(incoming, path, options);
  if (target === undefined) {
    return refusal("not_found");
  }
  const cookie = readPlayerCookie(request.headers.get("cookie"));
  if (originRefused(request, path, cookie, options.webOrigin)) {
    return refusal("csrf_rejected");
  }
  if (options.playerSession) {
    const step = authStepOf(request.method, path);
    if (step !== undefined) {
      return playerStep(step, request, path, cookie, options);
    }
    if (cookie.present && isOperatorPath(path)) {
      return refusal("not_found");
    }
  }
  return passThrough(request, target, path, cookie, options);
}
