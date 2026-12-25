import { describe, expect, it } from "vitest";
import type { ApiRequest, ApiResult, Client } from "#src/api/client.ts";
import { createCookieSession } from "#src/api/cookie-session.ts";
import { createSession, type Session } from "#src/api/session.ts";

/** Whoever began a request may have signed out, and somebody else in, before the server's 401 to it is here. */

const headers = new Headers();
const ok = (body: unknown = {}): ApiResult => ({ kind: "ok", status: 200, body, headers });
const REFUSED: ApiResult = {
  kind: "error",
  status: 401,
  code: "unauthenticated",
  message: null,
  details: {},
  headers,
};
const RENAME: Omit<ApiRequest, "accessToken"> = {
  method: "PATCH",
  path: "/v1/me",
  body: { username: "first" },
};

const issued = (name: string) => ({
  accessToken: `access-${name}`,
  refreshToken: `refresh-${name}`,
  expiresInSeconds: 3600,
  signedIn: true,
});

const NOTHING = (): void => undefined;

/** An API that keeps the first request waiting until `refuse`, and says yes to every other one. */
function slowApi() {
  const calls: string[] = [];
  let refuse = NOTHING;
  const waiting = new Promise<ApiResult>((resolve) => {
    refuse = () => resolve(REFUSED);
  });
  const client: Client = {
    request: async ({ path }) => {
      calls.push(path);
      if (path !== RENAME.path) return ok(issued("renewed"));
      return calls.filter((call) => call === path).length === 1 ? waiting : ok();
    },
  };
  return { client, calls, refuse: () => refuse() };
}

function phone(client: Client): Session {
  const data = new Map<string, string>();
  return createSession({
    client,
    now: () => 0,
    storage: {
      get: async (key) => data.get(key) ?? null,
      set: async (key, value) => void data.set(key, value),
      delete: async (key) => void data.delete(key),
    },
  });
}

const browser = (client: Client): Session => createCookieSession({ client });

describe.each([
  ["a phone", phone],
  ["a browser", browser],
])("a change of players on %s", (_where, sessionOf) => {
  it("sends nothing of the first player again under the second one's sign-in", async () => {
    const { client, calls, refuse } = slowApi();
    const session = sessionOf(client);
    await session.start(issued("first"));
    const change = session.request(RENAME);
    await session.signOut();
    await session.start(issued("second"));
    refuse();
    expect(await change).toEqual({ kind: "signed_out" });
    expect(calls).toEqual(["/v1/me", "/v1/auth/logout"]);
    // Nothing of it touches the second player.
    expect(await session.signedIn()).toBe(true);
    expect(await session.request(RENAME)).toMatchObject({ kind: "ok" });
  });

  it("still sends a request again after a refresh for the player who began it", async () => {
    const { client, calls, refuse } = slowApi();
    const session = sessionOf(client);
    await session.start(issued("first"));
    const change = session.request(RENAME);
    refuse();
    expect(await change).toMatchObject({ kind: "ok" });
    expect(calls.filter((path) => path === "/v1/me")).toHaveLength(2);
  });
});
