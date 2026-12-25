import type { PoolClient } from "pg";
import { AUTH_LIMITS } from "#src/auth/limits";
import { addressBucket } from "#src/auth/normalize";
import { checkPasswordPolicy } from "#src/auth/password";
import { breachCheckAndHash, type NotSet, type PasswordDeps } from "#src/auth/password-reset";
import { hashToken } from "#src/auth/keys";
import type { SessionOwner } from "#src/auth/session";
import {
  say,
  type Caller,
  type PasswordResult,
  type SignIn,
  type Throttled,
} from "#src/auth/sign-in";
import { findAccountByEmail } from "#src/auth/staff-store";
import { BUCKETS, countRecent, record } from "#src/auth/throttle";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import { withPreIdentityContext } from "#src/db/pre-identity";
import { onlyRow } from "#src/db/rows";
import { tellOwners } from "#src/organizers/owner-notices";

export type InviteView = Readonly<{
  organizerName: string;
  role: "editor" | "owner";
  email: string;
  accountExists: boolean;
}>;

type Refused = Readonly<{
  kind: "invalid" | "other_account" | "already_member" | "sign_in_to_accept";
}>;

export type InspectResult = Readonly<{ kind: "invite"; invite: InviteView }> | Refused | Throttled;
export type AcceptResult =
  | Readonly<{ kind: "joined"; organizerId: string }>
  | Refused
  | Readonly<{ kind: "reauth_required" }>;
export type AcceptNewResult =
  | Readonly<{ kind: "code_sent"; challengeToken: string; expiresInSeconds: number }>
  | Refused
  | NotSet
  | Throttled
  | Readonly<{ kind: "email_unavailable" }>;

export type Invites = Readonly<{
  inspect: (token: string, caller: Caller) => Promise<InspectResult>;
  accept: (token: string, who: SessionOwner, caller: Caller) => Promise<AcceptResult>;
  acceptNew: (
    input: { token: string; password: string },
    caller: Caller,
  ) => Promise<AcceptNewResult>;
}>;

const L = AUTH_LIMITS;

/** The invite functions' own SQLSTATE codes (migration 0008), and an email taken meanwhile. */
const REFUSALS: Readonly<Record<string, Refused["kind"]>> = {
  QI410: "invalid",
  QI403: "other_account",
  QI409: "already_member",
};

function refusalOf(error: unknown): Refused | undefined {
  const pg = error as { code?: string; constraint?: string };
  const kind = REFUSALS[pg.code ?? ""];
  if (kind !== undefined) {
    return { kind };
  }
  return pg.constraint === "staff_user_email_key" ? { kind: "sign_in_to_accept" } : undefined;
}

/** Counts one look or acceptance per client address: with a right link, each may cost a hash and a breach-list call. */
async function admitAddress(deps: PasswordDeps, caller: Caller): Promise<Throttled | undefined> {
  const key = deps.keys.addressKey(addressBucket(caller.address));
  return withConnection(deps.pool, (client) =>
    withRequestContext(client, {}, async () => {
      const recent = await countRecent(
        client,
        BUCKETS.inviteAddress,
        key,
        L.inviteChecksPerAddress.windowSeconds,
      );
      if (recent.count >= L.inviteChecksPerAddress.max) {
        return { kind: "throttled", retryAfterSeconds: recent.retryAfterSeconds } as const;
      }
      await record(client, BUCKETS.inviteAddress, key);
      return undefined;
    }),
  );
}

type Found = Readonly<{ email: string; role: "editor" | "owner"; organizerName: string }>;

async function readInvite(client: PoolClient): Promise<Found | undefined> {
  const { rows } = await client.query<{
    email: string;
    role: "editor" | "owner";
    organizer_name: string;
  }>(
    `SELECT i.email, i.role, o.name AS organizer_name
     FROM organizer_invite i JOIN organizer o ON o.id = i.organizer_id
     WHERE i.expires_at > now()`,
  );
  const row = rows[0];
  return row === undefined
    ? undefined
    : { email: row.email, role: row.role, organizerName: row.organizer_name };
}

/** What an invite link opens, before anyone signs in. The holder of the link already proved the mailbox. */
async function inspect(deps: PasswordDeps, token: string, caller: Caller): Promise<InspectResult> {
  const throttled = await admitAddress(deps, caller);
  if (throttled !== undefined) {
    return throttled;
  }
  const found = await withConnection(deps.pool, (client) =>
    withPreIdentityContext(client, { kind: "invite", tokenHash: hashToken(token) }, () =>
      readInvite(client),
    ),
  );
  if (found === undefined) {
    return { kind: "invalid" };
  }
  const account = await withConnection(deps.pool, (client) =>
    withPreIdentityContext(client, { kind: "email", email: found.email }, () =>
      findAccountByEmail(client, found.email),
    ),
  );
  return { kind: "invite", invite: { ...found, accountExists: account !== undefined } };
}

/** `accept_invite`'s code for an owner invite taken from a session that is not fresh (migration 0242). */
const NOT_FRESH = "QI401";

/** The organizer joined; after a handover also the addresses of its former and its new owner. */
type Joined = Readonly<{
  org: string;
  org_name: string;
  former_owner: string | null;
  new_owner: string | null;
}>;

/**
 * The signed-in person accepts; the database checks the invite was sent to their own email, and that a handover comes
 * from a fresh session (ADR-859). Both people in a handover are told.
 */
async function accept(
  deps: PasswordDeps,
  token: string,
  who: SessionOwner,
  caller: Caller,
): Promise<AcceptResult> {
  let joined: Joined;
  try {
    joined = await withConnection(deps.pool, (client) =>
      withPreIdentityContext(
        client,
        { kind: "invite", tokenHash: hashToken(token) },
        async ({ promote }) => {
          await promote(who.staffUserId);
          const { rows } = await client.query<Joined>(
            "SELECT * FROM accept_invite(decode($1, 'hex'), $2)",
            [who.tokenHash, caller.requestId ?? null],
          );
          return onlyRow(rows, "accept_invite");
        },
      ),
    );
  } catch (error) {
    if ((error as { code?: string }).code === NOT_FRESH) {
      return { kind: "reauth_required" };
    }
    const refused = refusalOf(error);
    if (refused === undefined) {
      throw error;
    }
    return refused;
  }
  say(deps, caller, "staff.invite_accepted", { user: who.staffUserId });
  const { org, org_name, former_owner, new_owner } = joined;
  if (former_owner !== null && new_owner !== null) {
    const change = { step: "handed_over", former: former_owner, owner: new_owner } as const;
    tellOwners(deps, { id: org, name: org_name }, change, caller);
  }
  return { kind: "joined", organizerId: org };
}

/**
 * Someone without an account accepts: the password passes the same rules as any other, the account is created with
 * the invite's email, and a sign-in code is emailed at once. No session comes from the link alone (ADR-078), and no
 * organizer either: an owner invite stays open, and is accepted once the code has signed its holder in (ADR-859).
 */
async function acceptNew(
  deps: PasswordDeps,
  signIn: SignIn,
  input: { token: string; password: string },
  caller: Caller,
): Promise<AcceptNewResult> {
  const throttled = await admitAddress(deps, caller);
  if (throttled !== undefined) {
    return throttled;
  }
  const tokenHash = hashToken(input.token);
  const found = await withConnection(deps.pool, (client) =>
    withPreIdentityContext(client, { kind: "invite", tokenHash }, () => readInvite(client)),
  );
  if (found === undefined) {
    return { kind: "invalid" };
  }
  const policy = checkPasswordPolicy(input.password, found.email);
  if (!policy.ok) {
    return { kind: "weak", reason: policy.reason };
  }
  const prepared = await breachCheckAndHash(deps, input.password, caller);
  if (prepared.kind !== "ready") {
    return prepared;
  }
  try {
    await withConnection(deps.pool, (client) =>
      withPreIdentityContext(client, { kind: "invite", tokenHash }, () =>
        client.query("SELECT * FROM accept_invite_new($1, $2)", [
          prepared.hash,
          caller.requestId ?? null,
        ]),
      ),
    );
  } catch (error) {
    const refused = refusalOf(error);
    if (refused === undefined) {
      throw error;
    }
    return refused;
  }
  say(deps, caller, "staff.invite_accepted_new");
  return chainSignIn(
    await signIn.passwordStep({ email: found.email, password: input.password }, caller),
  );
}

/** The new account signs in at once: the sign-in step emails its code, and the web shows the code step. */
function chainSignIn(result: PasswordResult): AcceptNewResult {
  switch (result.kind) {
    case "code_sent":
      return result;
    case "throttled":
    case "challenge_cap":
    case "resend_too_soon":
      return { kind: "throttled", retryAfterSeconds: result.retryAfterSeconds };
    case "busy":
      return { kind: "busy" };
    case "email_unavailable":
    // Stryker disable next-line all: unreachable: the account was created a moment ago with this very password
    case "invalid_credentials":
      return { kind: "email_unavailable" };
  }
}

/** Looking at and accepting team invites (FR-1012, FR-1723). */
export function createInvites(deps: PasswordDeps, signIn: SignIn): Invites {
  return {
    inspect: (token, caller) => inspect(deps, token, caller),
    accept: (token, who, caller) => accept(deps, token, who, caller),
    acceptNew: (input, caller) => acceptNew(deps, signIn, input, caller),
  };
}
