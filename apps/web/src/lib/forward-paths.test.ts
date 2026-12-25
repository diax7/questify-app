import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API_SECURITY_HEADERS } from "@questify/shared";
import { forward, type ForwardOptions } from "#src/lib/forward.ts";

const WEB = "https://app.questify.test";
const API = "http://api";
const ID = "0b9f6f3e-8d4c-4a51-9a51-1c2d3e4f5a6b";
const [ACCESS, REFRESH, NEXT] = ["a", "r", "n"].map((letter) => letter.repeat(43));
const PLAYER_COOKIE = `__Host-qs_player=${ACCESS}.${REFRESH}`;

type Call = Readonly<{ method: string; path: string; bearer: string | null }>;
type Rule = Readonly<{
  method: "GET" | "POST";
  path: string;
  headers?: Record<string, string>;
  options?: Partial<ForwardOptions>;
}>;

/** What the browser and the API see of one request: the answer, its cookies, and the calls the forwarder made. */
type Outcome = Readonly<{
  status: number;
  body: string;
  cookies: readonly string[];
  location: string | null;
  calls: readonly Call[];
}>;

/** The API behind the forwarder: a photo link on the image doors, a token pair on the sign-in ones. */
function apiAnswer(path: string): Response {
  if (path.includes("/images/")) {
    const location = "https://photos.questify.test/p.webp?signature=1";
    return new Response(null, { status: 302, headers: { location } });
  }
  return Response.json(
    path.startsWith("/v1/auth/")
      ? { accessToken: NEXT, refreshToken: NEXT, expiresInSeconds: 3600 }
      : { ok: true },
  );
}

async function outcomeOf(rule: Rule, path = rule.path): Promise<Outcome> {
  const calls: Call[] = [];
  const response = await forward(
    new Request(`${WEB}${path}`, {
      method: rule.method,
      headers: { "content-type": "application/json", ...rule.headers },
      ...(rule.method === "POST" ? { body: "{}" } : {}),
    }),
    {
      apiOrigin: API,
      timeoutMs: 2_000,
      maxBodyBytes: 1_024,
      log: () => undefined,
      webOrigin: WEB,
      playerSession: true,
      refuseConsoleApi: false,
      fetchImpl: async (input, init) => {
        const called = decodeURIComponent(new URL(String(input)).pathname);
        const headers = new Headers(init?.headers);
        calls.push({
          method: init?.method ?? "GET",
          path: called,
          bearer: headers.get("authorization"),
        });
        return apiAnswer(called);
      },
      ...rule.options,
    },
  );
  return {
    status: response.status,
    body: await response.text(),
    cookies: response.headers.getSetCookie(),
    location: response.headers.get("location"),
    calls,
  };
}

/** Every way to write `path` with one of its letters or digits after `/v1/` escaped. */
const escapedOnce = (path: string): string[] =>
  Array.from({ length: path.length - 4 }, (_, index) => index + 4)
    .filter((at) => /[a-z0-9]/u.test(path[at] ?? ""))
    .map((at) => `${path.slice(0, at)}%${path.charCodeAt(at).toString(16)}${path.slice(at + 1)}`);

describe("the forwarder reads one path, decoded as the API's router decodes it", () => {
  beforeEach(() => {
    vi.stubEnv("MEDIA_HOST", "photos.questify.test");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const cookie = { cookie: PLAYER_COOKIE };
  const origin = { origin: WEB };
  const rules: readonly (readonly [string, Rule, Partial<Outcome>])[] = [
    [
      "the console's API on the public host",
      { method: "GET", path: "/v1/admin/players", options: { refuseConsoleApi: true } },
      { status: 404, calls: [] },
    ],
    ...(["/v1/auth/verify", "/v1/auth/signup"] as const).map(
      (path) =>
        [
          `the sign-in step ${path}`,
          { method: "POST", path, headers: origin },
          { status: 200, body: JSON.stringify({ signedIn: true, expiresInSeconds: 3600 }) },
        ] as const,
    ),
    [
      "the refresh step",
      { method: "POST", path: "/v1/auth/refresh", headers: { ...cookie, ...origin } },
      { status: 200, body: JSON.stringify({ signedIn: true, expiresInSeconds: 3600 }) },
    ],
    [
      "the sign-out step",
      { method: "POST", path: "/v1/auth/logout", headers: { ...cookie, ...origin } },
      { status: 204, body: "" },
    ],
    ...[
      "/v1/operator/events",
      "/v1/operator-invites/preview",
      "/v1/me/operator-events",
      `/v1/me/operator-events/${ID}`,
      `/v1/events/${ID}/operator/play`,
    ].map(
      (path) =>
        [
          `the phone-only path ${path}`,
          { method: "GET", path, headers: cookie },
          { status: 404, calls: [] },
        ] as const,
    ),
    ...["/v1/staff/me", "/v1/admin/players", "/v1/device", "/v1/device/state"].map(
      (path) =>
        [
          `no player token to ${path}`,
          { method: "GET", path, headers: cookie },
          { status: 200, calls: [{ method: "GET", path, bearer: null }] },
        ] as const,
    ),
    [
      "the player's token to a player path",
      { method: "GET", path: "/v1/me/devices", headers: cookie },
      { calls: [{ method: "GET", path: "/v1/me/devices", bearer: `Bearer ${ACCESS}` }] },
    ],
    [
      "the Origin of a sign-in write",
      { method: "POST", path: "/v1/auth/code" },
      { status: 403, calls: [] },
    ],
    [
      "the photo link of an image door",
      { method: "GET", path: `/v1/events/${ID}/images/${ID}` },
      { status: 302, location: "https://photos.questify.test/p.webp?signature=1" },
    ],
  ];

  it.each(rules)("holds %s, whichever letter is escaped", async (_name, rule, expected) => {
    const plain = await outcomeOf(rule);
    expect(plain).toMatchObject(expected);
    expect(plain.body).not.toContain(NEXT);
    const escaped = escapedOnce(rule.path);
    expect(escaped.length).toBeGreaterThan(5);
    for (const path of escaped) {
      expect(await outcomeOf(rule, path), path).toEqual(plain);
    }
  });

  it.each([
    ["does not decode", "/v1/%c0%ae%c0%ae/me"],
    ["breaks off", "/v1/players/%E0%A4%A"],
    ["still holds an escape after one decoding", "/v1/%256fperator/events"],
    ["still holds an escaped dot after one decoding", "/v1/%252e%252e/healthz"],
  ])("refuses a path that %s with 400, before any rule and any call", async (_name, path) => {
    const refused = await outcomeOf({ method: "POST", path, headers: cookie });
    expect(refused).toMatchObject({ status: 400, calls: [] });
    expect(JSON.parse(refused.body)).toMatchObject({ code: "invalid_request" });
    const response = await forward(new Request(`${WEB}${path}`), {
      apiOrigin: API,
      timeoutMs: 1,
      maxBodyBytes: 1,
      log: () => undefined,
      webOrigin: WEB,
      playerSession: false,
      refuseConsoleApi: true,
    });
    expect(response.status).toBe(400);
    for (const [name, value] of Object.entries(API_SECURITY_HEADERS)) {
      expect(response.headers.get(name)).toBe(value);
    }
  });

  it.each(["/v1/players/%D9%86%D9%88%D8%B1%D8%A9", "/v1/admin/words/100%25", "/v1/players/a%20b"])(
    "passes the escaped name in %s on as it was typed",
    async (path) => {
      let called = "";
      const response = await forward(new Request(`${WEB}${path}`), {
        apiOrigin: API,
        timeoutMs: 2_000,
        maxBodyBytes: 1_024,
        log: () => undefined,
        webOrigin: WEB,
        playerSession: true,
        refuseConsoleApi: false,
        fetchImpl: async (input) => {
          called = String(input);
          return Response.json({});
        },
      });
      expect(response.status).toBe(200);
      expect(called).toBe(`${API}${path}`);
    },
  );
});
