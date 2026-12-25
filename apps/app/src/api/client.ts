import type { Language, LocalizedText } from "@questify/shared";

/** What one call to the API came to. HTTP errors are answers, not exceptions: the screens show `message`. */
export type ApiResult =
  | Readonly<{ kind: "ok"; status: number; body: unknown; headers: Headers }>
  | Readonly<{
      kind: "error";
      status: number;
      code: string;
      message: LocalizedText | null;
      details: Readonly<Record<string, unknown>>;
      headers: Headers;
    }>
  | Readonly<{ kind: "network" }>;

export type ApiRequest = Readonly<{
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  path: string;
  body?: unknown;
  /** A raw body sent as it is with its own type, in place of JSON: a photo upload (T-301b). */
  raw?: Readonly<{ data: Blob; type: string }>;
  /** This call's own limit, for a slow one such as a photo upload; otherwise 8 seconds for a read and 15 for a write. */
  timeoutMs?: number;
  /** The access token, for the player's own routes. */
  accessToken?: string;
  headers?: Readonly<Record<string, string>>;
}>;

export type ClientDeps = Readonly<{
  baseUrl: string;
  /** The app's install id (X-Device-Id): it lets the API hold limits per install. */
  deviceId: () => Promise<string>;
  language: () => Language;
  /** The build's version from its config (X-App-Version): the API answers 426 to a build below its minimum. */
  appVersion?: string | undefined;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** How long a read that got no answer waits before its second try. */
  pauseMs?: () => number;
  /** Told what every call that was sent came to: whether the API can be reached, and whether it still takes this build. */
  onAnswer?: (answer: ApiResult) => void;
}>;

export type Client = Readonly<{ request: (request: ApiRequest) => Promise<ApiResult> }>;

/** A person waits for a read, so it gives up sooner. A write may have reached the server and is worth waiting for. */
const READ_LIMIT_MS = 8_000;
const WRITE_LIMIT_MS = 15_000;

/** A call's own limit, then the client's, then the one for its kind. */
const limitOf = (deps: ClientDeps, request: ApiRequest): number =>
  request.timeoutMs ??
  deps.timeoutMs ??
  (request.method === "GET" ? READ_LIMIT_MS : WRITE_LIMIT_MS);

/** Never at once, and not at the same moment for every phone in a hall that lost its connection. */
const shortPause = (): number => 200 + Math.random() * 400;

const DEV_API = "https://questify-api-staging-3ez01s.cranl.net";

/**
 * The API's base URL. In development it defaults to staging; a release build must name its API, over https, or the
 * app stops at start: a forgotten setting must never send real players to staging (MASVS-NETWORK).
 *
 * @throws Error naming `EXPO_PUBLIC_API_URL` and what it must be.
 */
export function apiBaseUrl(configured: string | undefined, development: boolean): string {
  if (configured === undefined || configured === "") {
    if (development) {
      return DEV_API;
    }
    throw new Error(
      "EXPO_PUBLIC_API_URL is not set: a release build must name its API (an https origin).",
    );
  }
  // Checked by pattern, not `URL`: React Native's `URL` accepts anything and never throws.
  const url = /^(https?):\/\/([A-Za-z0-9.-]+(?::[0-9]{1,5})?)(?:\/\S*)?$/.exec(configured.trim());
  if (url === null) {
    throw new Error(`EXPO_PUBLIC_API_URL "${configured}" is not a URL.`);
  }
  if (url[1] !== "https" && !development) {
    throw new Error(`EXPO_PUBLIC_API_URL must be https in a release build, not "${configured}".`);
  }
  return `${url[1]}://${(url[2] ?? "").toLowerCase()}`;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isLocalized = (value: unknown): value is LocalizedText =>
  isRecord(value) && typeof value["ar"] === "string" && typeof value["en"] === "string";

function errorOf(status: number, body: unknown, headers: Headers): ApiResult {
  const code = isRecord(body) && typeof body["code"] === "string" ? body["code"] : "unknown_error";
  return {
    kind: "error",
    status,
    code,
    message: isRecord(body) && isLocalized(body["message"]) ? body["message"] : null,
    details: isRecord(body) && isRecord(body["details"]) ? body["details"] : {},
    headers,
  };
}

/** The body as JSON; an unreadable body is undefined, a body cut off by the timeout is a network failure. */
async function readJson(response: Response, signal: AbortSignal): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    return undefined;
  }
}

/** A path segment as the server would read it: percent escapes undone, or itself when they are malformed. */
function decodedSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * Whether `path` stays where its caller meant. Call sites encode every id they put in a path (`encodeURIComponent`);
 * this is the second wall for a value that still arrives as a dot segment (`encodeURIComponent("..")` is `..`) or
 * raw: an address from the router, such as a crafted `/play` link, must not retarget the same-origin request with
 * `..`, `//`, a backslash or `#`. A request is a fixed `/v1/...` path plus an optional query.
 */
export function isSafePath(path: string): boolean {
  if (!path.startsWith("/") || path.includes("#") || path.includes("\\")) {
    return false;
  }
  const route = path.split("?")[0] ?? "";
  return (
    !route.includes("//") &&
    !route.split("/").some((segment) => {
      const decoded = decodedSegment(segment);
      return decoded === "." || decoded === ".." || decoded.includes("/") || decoded.includes("\\");
    })
  );
}

/** The body of one call: a raw one as it is, else JSON, else none. */
const bodyOf = (request: ApiRequest): { body?: Blob | string } => {
  if (request.raw !== undefined) return { body: request.raw.data };
  // Stryker disable next-line ConditionalExpression: equivalent: JSON.stringify(undefined) is undefined, no body either way
  return request.body === undefined ? {} : { body: JSON.stringify(request.body) };
};

/** The headers of one call: the install id, the language, the build's version, JSON and the access token. */
function headersOf(
  deps: ClientDeps,
  request: ApiRequest,
  deviceId: string,
): Record<string, string> {
  const headers: Record<string, string> = {
    accept: "application/json",
    "accept-language": deps.language(),
    "x-device-id": deviceId,
    ...(deps.appVersion === undefined ? {} : { "x-app-version": deps.appVersion }),
    ...request.headers,
  };
  if (request.raw !== undefined) {
    headers["content-type"] = request.raw.type;
  } else if (request.body !== undefined) {
    headers["content-type"] = "application/json";
  }
  if (request.accessToken !== undefined) {
    headers["authorization"] = `Bearer ${request.accessToken}`;
  }
  return headers;
}

/** Calls the API with a timeout, the install id and the language; never throws for an HTTP or network failure. */
export function createClient(deps: ClientDeps): Client {
  const send = async (request: ApiRequest): Promise<ApiResult> => {
    let deviceId: string;
    try {
      deviceId = await deps.deviceId();
    } catch {
      // The install id could not be read (local storage failed): no request, the same answer as no network.
      return { kind: "network" };
    }
    const headers = headersOf(deps, request, deviceId);
    // A timer of our own (React Native's AbortSignal has no `timeout` helper), over the headers and the body.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limitOf(deps, request));
    let response: Response;
    let body: unknown;
    try {
      response = await (deps.fetchImpl ?? fetch)(`${deps.baseUrl}${request.path}`, {
        method: request.method,
        headers,
        ...bodyOf(request),
        signal: controller.signal,
      });
      // Stryker disable next-line ConditionalExpression: equivalent: an empty 204 fails to parse and reads as undefined anyway
      body = response.status === 204 ? undefined : await readJson(response, controller.signal);
    } catch {
      return { kind: "network" };
    } finally {
      clearTimeout(timer);
    }
    return response.ok
      ? { kind: "ok", status: response.status, body, headers: response.headers }
      : errorOf(response.status, body, response.headers);
  };
  /**
   * A read that got no answer is tried once more: asking twice changes nothing on the server. An answer, a refusal
   * included, is final, and a write is never repeated here (its caller knows whether it carries an idempotency key).
   */
  const ask = async (request: ApiRequest): Promise<ApiResult> => {
    const first = await send(request);
    if (first.kind !== "network" || request.method !== "GET") {
      return first;
    }
    await new Promise((resolve) => setTimeout(resolve, (deps.pauseMs ?? shortPause)()));
    return send(request);
  };
  return {
    // A path that would leave its route is never sent: the same answer as no network.
    request: async (request) => {
      if (isSafePath(request.path)) {
        const result = await ask(request);
        deps.onAnswer?.(result);
        return result;
      }
      if (typeof __DEV__ !== "undefined" && __DEV__) {
        // oxlint-disable-next-line no-console -- a developer-only hint; the path is left out, it can hold a code or a token
        console.warn("A request was not sent: its path would leave its route.");
      }
      return { kind: "network" };
    },
  };
}
