import { createHash, randomBytes } from "node:crypto";
import type { Client } from "pg";
import { postCode, postPassword, sessionCookieOf, type TestApp } from "#test/support/auth-app";

export type Bilingual = Readonly<{ en: string; ar: string }>;
export const t = (en: string, ar: string): Bilingual => ({ en, ar });

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
/** One caller of the API. Every refusal stops the seed and names the call, so a changed rule is found at once. */
export type Caller = <T = Record<string, unknown>>(
  method: Method,
  url: string,
  payload?: object,
) => Promise<T>;

const addresses = { count: 0 };
/** The database's owner, for what no route writes. */
export type Owner = Pick<Client, "query">;
/** The owner's one connection for steps that run side by side: each query waits for the one before it. */
export function inTurn(client: Client): Owner {
  let last: Promise<unknown> = Promise.resolve();
  const query = (sql: string, values?: unknown[]): Promise<unknown> => {
    const next = last.then(() => client.query(sql, values));
    last = next.catch(() => undefined);
    return next;
  };
  return { query: query as Client["query"] };
}

/** One address per caller, as people on their own phones and laptops have. */
const nextAddress = (): string => {
  addresses.count += 1;
  return `198.51.100.${(addresses.count % 250) + 1}`;
};

/** A picture goes as it is, with its own type; anything else as JSON. */
const typeOf = (payload?: object): Readonly<Record<string, string>> =>
  Buffer.isBuffer(payload)
    ? { "content-type": payload[0] === 0x89 ? "image/png" : "image/jpeg" }
    : {};

function callerWith(test: TestApp, headers: Readonly<Record<string, string>>): Caller {
  let calls = 0;
  const own = { ...headers, "x-forwarded-for": nextAddress() };
  return async <T>(method: Method, url: string, payload?: object) => {
    calls += 1;
    const answer = await test.app.inject({
      method,
      url,
      headers: { ...own, ...typeOf(payload), "idempotency-key": `demo-world-${calls}` },
      ...(payload === undefined ? {} : { payload }),
    });
    if (answer.statusCode >= 400) {
      throw new Error(`${method} ${url} answered ${answer.statusCode}: ${answer.body}`);
    }
    return (answer.body === "" ? undefined : answer.json()) as T;
  };
}

/** A signed-in staff member: password, emailed code, session cookie. */
export async function staffCaller(test: TestApp, email: string, origin: string): Promise<Caller> {
  const headers = { origin };
  const first = await postPassword(test, email, undefined, headers);
  const { challengeToken } = first.json<{ challengeToken: string }>();
  const done = await postCode(test, challengeToken, test.mail.lastCode(email), headers);
  return callerWith(test, { origin, cookie: sessionCookieOf(done) });
}

/** A player with a session of their own, without the emailed code: only the demo's own sign-ins need one. */
export async function playerCaller(test: TestApp, owner: Owner, player: string): Promise<Caller> {
  const token = randomBytes(32).toString("base64url");
  await owner.query(
    `INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')`,
    [player, createHash("sha256").update(token).digest()],
  );
  return callerWith(test, { authorization: `Bearer ${token}` });
}

/** A player signed in as the app does it: the documents in force accepted, a code asked for by email and typed back. */
export async function emailedPlayer(test: TestApp, email: string): Promise<Caller> {
  const guest = callerWith(test, {});
  type InForce = Readonly<{ documents: readonly { document: string; version: string }[] }>;
  const { documents } = await guest<InForce>("GET", "/v1/legal");
  const version = (name: string) => documents.find(({ document }) => document === name)?.version;
  const asked = await guest<{ challengeToken: string }>("POST", "/v1/auth/code", {
    channel: "email",
    value: email,
    accept: { terms: version("terms_of_use"), privacy: version("privacy_policy") },
  });
  const { accessToken } = await guest<{ accessToken: string }>("POST", "/v1/auth/verify", {
    challengeToken: asked.challengeToken,
    code: test.mail.lastCode(email),
  });
  return callerWith(test, { authorization: `Bearer ${accessToken}` });
}

/** A screen's page before anyone pairs it: the code it shows, and the page with the cookie it was given. */
export async function openPairing(
  test: TestApp,
  origin: string,
  kind: string,
): Promise<Readonly<{ code: string; page: Caller }>> {
  const answer = await test.app.inject({
    method: "POST",
    url: "/v1/device/pairing",
    headers: { origin, "x-forwarded-for": nextAddress() },
    payload: { kind },
  });
  const cookie = String(answer.headers["set-cookie"] ?? "").split(";")[0] ?? "";
  const { code } = answer.json<{ code: string }>();
  return { code, page: callerWith(test, { origin, cookie }) };
}
