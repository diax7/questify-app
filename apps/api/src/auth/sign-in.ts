import { randomUUID } from "node:crypto";
import type { Language } from "@questify/shared";
import type { Pool, PoolClient } from "pg";
import { recordAudit } from "#src/audit/record";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import { withPreIdentityContext } from "#src/db/pre-identity";
import type { EmailSender } from "#src/auth/email/sender";
import { newSignInAlertEmail, signInCodeEmail } from "#src/auth/email/templates";
import { generateCode, generateToken, hashToken, safeEqual, type AuthKeys } from "#src/auth/keys";
import { AUTH_LIMITS } from "#src/auth/limits";
import {
  addressBucket,
  codePointLength,
  isPlausibleEmail,
  normalizeEmail,
} from "#src/auth/normalize";
import {
  MAX_PASSWORD_LENGTH,
  dummyVerify,
  hashPassword,
  needsRehash,
  verifyPassword,
} from "#src/auth/password";
import {
  deleteOwnChallenges,
  bumpAttempts,
  consumeChallenge,
  findAccountByEmail,
  insertChallenge,
  openStaffSession,
  killChallenge,
  lockChallenge,
  readAccount,
  replaceCode,
  setPasswordHash,
  type Account,
  type Challenge,
  type PublicAccount,
  type Surface,
} from "#src/auth/staff-store";
import {
  BUCKETS,
  clearKey,
  countRecent,
  forget,
  record,
  tryLock,
  waitForRoom,
  type Bucket,
  type Limit,
} from "#src/auth/throttle";
import { GateBusyError, type VerifyGate } from "#src/auth/verify-gate";

export type AuthLog = (event: string, fields?: Readonly<Record<string, string | number>>) => void;

export type SignInDeps = Readonly<{
  pool: Pool;
  keys: AuthKeys;
  email: EmailSender;
  gate: VerifyGate;
  /** Told about every new platform-admin session, besides the admin's own mailbox. */
  securityAlertEmail: string | undefined;
}>;

/** Who is asking: the client address and browser, kept on the session so the person can recognise it. */
export type Caller = Readonly<{
  address: string;
  userAgent: string | null;
  /** Writes an event to the request's own log, so it carries the request id. */
  log: AuthLog;
  /** The request id, so an audit entry can be traced to its request. */
  requestId?: string | undefined;
  /** The language the request asked for, when it is one of ours: it comes first in an email we send this person. */
  lang?: Language | undefined;
}>;

export type Throttled = Readonly<{ kind: "throttled"; retryAfterSeconds: number }>;
/** A code went to this mailbox less than a minute ago. */
export type TooSoon = Readonly<{ kind: "resend_too_soon"; retryAfterSeconds: number }>;

export type PasswordResult =
  | Readonly<{ kind: "code_sent"; challengeToken: string; expiresInSeconds: number }>
  | Readonly<{ kind: "invalid_credentials" }>
  | Throttled
  | TooSoon
  | Readonly<{ kind: "challenge_cap"; retryAfterSeconds: number }>
  | Readonly<{ kind: "busy" }>
  | Readonly<{ kind: "email_unavailable" }>;

export type CodeResult =
  | Readonly<{ kind: "signed_in"; sessionToken: string; account: PublicAccount }>
  | Readonly<{ kind: "invalid_code"; attemptsLeft: number }>
  | Readonly<{ kind: "challenge_expired" }>
  | Throttled;

export type ResendResult =
  | Readonly<{ kind: "resent" }>
  | Readonly<{ kind: "challenge_expired" }>
  | TooSoon
  | Readonly<{ kind: "resend_limit" }>
  | Readonly<{ kind: "email_unavailable" }>;

/** A staff resend, which is also counted per client address before the token is looked up (ADR-823). */
export type StaffResendResult = ResendResult | Throttled;

export type SignIn = Readonly<{
  passwordStep: (
    input: { email: string; password: string },
    caller: Caller,
  ) => Promise<PasswordResult>;
  /**
   * The second step; `surface` is the host the request came from (`surfaceOf`). The session is a console one only for a
   * platform admin signing in there (ADR-720).
   */
  codeStep: (
    input: { challengeToken: string; code: string; surface: Surface },
    caller: Caller,
  ) => Promise<CodeResult>;
  resend: (input: { challengeToken: string }, caller: Caller) => Promise<StaffResendResult>;
}>;

const L = AUTH_LIMITS;
const EXPIRES_IN_MINUTES = L.challengeValiditySeconds / 60;
/** One code to a mailbox, then a minute until the next. */
export const ONE_CODE: Limit = { max: 1, windowSeconds: L.resendSpacingSeconds };

/** Logs an event with a short keyed tag of the client address (never the address), so abuse can be told apart. */
export function say(
  deps: Pick<SignInDeps, "keys">,
  caller: Caller,
  event: string,
  fields: Readonly<Record<string, string | number>> = {},
): void {
  const tag = deps.keys.addressKey(addressBucket(caller.address)).toString("hex").slice(0, 12);
  caller.log(event, { addr: tag, ...fields });
}

export const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.name : "unknown";

export type Keys = Readonly<{ email: Buffer; address: Buffer }>;

const throttledFor = (wait: number | undefined): Throttled | undefined =>
  wait === undefined ? undefined : { kind: "throttled", retryAfterSeconds: wait };

/**
 * The failure window of an email, for a code that was emailed to it; how long to wait when it is full. The address's
 * window is left out on purpose: whoever types an emailed code reads that mailbox, each challenge takes five tries, and
 * a neighbour's wrong passwords must not refuse a right code (ADR-850).
 */
export async function exceededEmailWindow(
  client: PoolClient,
  keys: Keys,
): Promise<Throttled | undefined> {
  return throttledFor(await waitForRoom(client, BUCKETS.failEmail, keys.email, L.failuresPerEmail));
}

/** The failure windows in front of a password, the email's and the address's; how long to wait when either is full. */
async function exceededWindow(client: PoolClient, keys: Keys): Promise<Throttled | undefined> {
  return (
    (await exceededEmailWindow(client, keys)) ??
    throttledFor(await waitForRoom(client, BUCKETS.failAddress, keys.address, L.failuresPerAddress))
  );
}

export async function recordFailure(client: PoolClient, keys: Keys): Promise<void> {
  await record(client, BUCKETS.failEmail, keys.email);
  await record(client, BUCKETS.failAddress, keys.address);
}

export type Reservation = Readonly<{ emailAt: string; addressAt: string }>;

/** Counts first, then records this attempt as a failure that a success will take back. */
export async function reserveAttempt(
  deps: SignInDeps,
  keys: Keys,
): Promise<Throttled | (Reservation & { kind: "reserved" })> {
  return withConnection(deps.pool, (client) =>
    withRequestContext(client, {}, async () => {
      if (!(await tryLock(client, keys.email))) {
        return { kind: "throttled", retryAfterSeconds: 1 } as const;
      }
      const full = await exceededWindow(client, keys);
      if (full !== undefined) {
        return full;
      }
      return {
        kind: "reserved",
        emailAt: await record(client, BUCKETS.failEmail, keys.email),
        addressAt: await record(client, BUCKETS.failAddress, keys.address),
      } as const;
    }),
  );
}

export async function releaseReservation(
  client: PoolClient,
  keys: Keys,
  reservation: Reservation,
): Promise<void> {
  await forget(client, BUCKETS.failEmail, keys.email, reservation.emailAt);
  await forget(client, BUCKETS.failAddress, keys.address, reservation.addressAt);
}

async function lookupAccount(deps: SignInDeps, email: string): Promise<Account | undefined> {
  if (!isPlausibleEmail(email)) {
    return undefined;
  }
  return withConnection(deps.pool, (client) =>
    withPreIdentityContext(client, { kind: "email", email }, () =>
      findAccountByEmail(client, email),
    ),
  );
}

/** Real accounts and unknown emails both pay for one password check, so timing reveals nothing. */
async function checkPassword(
  deps: SignInDeps,
  account: Account | undefined,
  password: string,
): Promise<Account | "wrong" | "busy"> {
  try {
    return await deps.gate.run(async () => {
      if (account === undefined || account.status !== "active") {
        await dummyVerify(password);
        return "wrong";
      }
      return (await verifyPassword(account.passwordHash, password)) ? account : "wrong";
    });
  } catch (error) {
    if (error instanceof GateBusyError) {
      return "busy";
    }
    throw error;
  }
}

type Opened =
  | Readonly<{ kind: "opened"; challengeToken: string; code: string }>
  | TooSoon
  | Readonly<{ kind: "challenge_cap"; retryAfterSeconds: number }>;

/**
 * Takes back the reserved failure, applies the hourly challenge cap and the minute between two codes, and replaces the
 * user's challenge.
 */
async function openChallenge(
  deps: SignInDeps,
  account: Account,
  keys: Keys,
  reservation: Reservation,
): Promise<Opened> {
  return withConnection(deps.pool, (client) =>
    withPreIdentityContext(client, { kind: "email", email: account.email }, async ({ promote }) => {
      await promote(account.id);
      await releaseReservation(client, keys, reservation);
      const userKey = deps.keys.userKey(account.id);
      if (!(await tryLock(client, userKey))) {
        return { kind: "challenge_cap", retryAfterSeconds: 1 } as const;
      }
      const recent = await countRecent(
        client,
        BUCKETS.challengeUser,
        userKey,
        L.challengesPerUser.windowSeconds,
      );
      if (recent.count >= L.challengesPerUser.max) {
        return { kind: "challenge_cap", retryAfterSeconds: recent.retryAfterSeconds } as const;
      }
      const wait = await waitForRoom(client, BUCKETS.signInCodeWait, keys.email, ONE_CODE);
      if (wait !== undefined) {
        return { kind: "resend_too_soon", retryAfterSeconds: wait } as const;
      }
      await record(client, BUCKETS.challengeUser, userKey);
      await record(client, BUCKETS.signInCodeWait, keys.email);
      await deleteOwnChallenges(client);
      const token = generateToken();
      const code = generateCode();
      const id = randomUUID();
      await insertChallenge(client, {
        id,
        staffUserId: account.id,
        tokenHash: token.hash,
        codeHash: deps.keys.codeHash(id, code),
        validForSeconds: L.challengeValiditySeconds,
      });
      return { kind: "opened", challengeToken: token.token, code } as const;
    }),
  );
}

/** Ends the challenge a token opens and the wait for the next code. Used when its code could not be emailed. */
async function endChallenge(deps: SignInDeps, to: string, challengeToken: string): Promise<void> {
  await withConnection(deps.pool, (client) =>
    withPreIdentityContext(
      client,
      { kind: "challenge", tokenHash: hashToken(challengeToken) },
      async () => {
        await killChallenge(client);
        await clearKey(client, BUCKETS.signInCodeWait, deps.keys.emailKey(to));
      },
    ),
  );
}

/** Sends the code. If no sender takes it, the challenge is ended so the person starts over. */
async function deliverCode(
  deps: SignInDeps,
  caller: Caller,
  to: string,
  code: string,
  challengeToken: string,
): Promise<boolean> {
  try {
    await deps.email.send({
      to,
      ...signInCodeEmail({ code, expiresInMinutes: EXPIRES_IN_MINUTES, lang: caller.lang }),
    });
    return true;
  } catch (error) {
    say(deps, caller, "staff.email_unavailable", { reason: reasonOf(error) });
    await endChallenge(deps, to, challengeToken);
    return false;
  }
}

/** Makes the stored hash current when the parameters changed. A failure is logged and never blocks sign-in. */
async function refreshHash(
  deps: SignInDeps,
  caller: Caller,
  account: Account,
  password: string,
): Promise<void> {
  if (!needsRehash(account.passwordHash)) {
    return;
  }
  try {
    const fresh = await deps.gate.run(() => hashPassword(password));
    await withConnection(deps.pool, (client) =>
      withPreIdentityContext(
        client,
        { kind: "email", email: account.email },
        async ({ promote }) => {
          await promote(account.id);
          await setPasswordHash(client, account.id, fresh);
        },
      ),
    );
  } catch (error) {
    say(deps, caller, "staff.rehash_failed", { reason: reasonOf(error) });
  }
}

export function keysFor(deps: Pick<SignInDeps, "keys">, email: string, caller: Caller): Keys {
  return {
    email: deps.keys.emailKey(email),
    address: deps.keys.addressKey(addressBucket(caller.address)),
  };
}

async function passwordStep(
  deps: SignInDeps,
  input: { email: string; password: string },
  caller: Caller,
): Promise<PasswordResult> {
  const email = normalizeEmail(input.email);
  if (codePointLength(input.password) > MAX_PASSWORD_LENGTH) {
    return { kind: "invalid_credentials" };
  }
  const keys = keysFor(deps, email, caller);
  const reservation = await reserveAttempt(deps, keys);
  if (reservation.kind === "throttled") {
    say(deps, caller, "staff.throttled", { step: "password" });
    return reservation;
  }
  const verdict = await checkPassword(deps, await lookupAccount(deps, email), input.password);
  if (verdict === "busy") {
    await withConnection(deps.pool, (client) =>
      withRequestContext(client, {}, () => releaseReservation(client, keys, reservation)),
    );
    return { kind: "busy" };
  }
  if (verdict === "wrong") {
    say(deps, caller, "staff.password_failed");
    return { kind: "invalid_credentials" };
  }
  const account = verdict;
  const opened = await openChallenge(deps, account, keys, reservation);
  if (opened.kind === "challenge_cap") {
    say(deps, caller, "staff.throttled", { step: "challenge_cap" });
  }
  if (opened.kind !== "opened") {
    return opened;
  }
  say(deps, caller, "staff.password_ok", { user: account.id });
  await refreshHash(deps, caller, account, input.password);
  if (!(await deliverCode(deps, caller, account.email, opened.code, opened.challengeToken))) {
    return { kind: "email_unavailable" };
  }
  return {
    kind: "code_sent",
    challengeToken: opened.challengeToken,
    expiresInSeconds: L.challengeValiditySeconds,
  };
}

/**
 * Inside the caller's transaction, as the user: stores the new session on its surface, ends the oldest ones beyond the
 * cap, and audits the opening. Shared by sign-in and sign-up, so both open a session the same way.
 */
export async function openSession(
  client: PoolClient,
  opening: Readonly<{ staffUserId: string; tokenHash: string; surface: Surface }>,
  caller: Caller,
): Promise<void> {
  const { id, endedOlder } = await openStaffSession(client, {
    tokenHash: opening.tokenHash,
    userAgent: caller.userAgent,
    ip: caller.address,
    surface: opening.surface,
  });
  await recordAudit(client, {
    actor: { type: "staff", id: opening.staffUserId },
    action: "staff.session.open",
    target: { type: "staff_session", id },
    after: { endedOlderSessions: endedOlder, surface: opening.surface },
    requestId: caller.requestId,
  });
}

/**
 * Only a platform admin's sign-in on the console host opens a console session; anyone else gets a dashboard one, which
 * no console door takes (T-810d, ADR-720).
 */
export const sessionSurface = (asked: Surface, account: PublicAccount): Surface =>
  asked === "console" && account.platformRole === "admin" ? "console" : "dashboard";

type Judged = CodeResult | Readonly<{ kind: "ok"; account: PublicAccount }>;

/** A locked challenge that can still take a code or a resend: found, not consumed, not expired, attempts left. */
export const isUsable = (challenge: Challenge | undefined): challenge is Challenge =>
  challenge !== undefined &&
  !challenge.consumed &&
  !challenge.expired &&
  challenge.attempts < L.maxCodeAttempts;

/** Checks one code guess inside the locked challenge. Wrong guesses are recorded and returned, not thrown. */
async function judgeCode(
  deps: SignInDeps,
  client: PoolClient,
  challenge: Challenge,
  account: PublicAccount,
  code: string,
  caller: Caller,
): Promise<Judged> {
  const keys = keysFor(deps, account.email, caller);
  if (!(await tryLock(client, keys.email))) {
    return { kind: "throttled", retryAfterSeconds: 1 };
  }
  const full = await exceededEmailWindow(client, keys);
  if (full !== undefined) {
    return full;
  }
  if (!(await bumpAttempts(client, challenge.id))) {
    return { kind: "challenge_expired" };
  }
  if (!safeEqual(deps.keys.codeHash(challenge.id, code), challenge.codeHash)) {
    await recordFailure(client, keys);
    return { kind: "invalid_code", attemptsLeft: L.maxCodeAttempts - (challenge.attempts + 1) };
  }
  return { kind: "ok", account };
}

async function codeStep(
  deps: SignInDeps,
  input: { challengeToken: string; code: string; surface: Surface },
  caller: Caller,
): Promise<CodeResult> {
  const tokenHash = hashToken(input.challengeToken);
  const session = generateToken();
  const outcome = await withConnection(deps.pool, (client) =>
    withPreIdentityContext(client, { kind: "challenge", tokenHash }, async ({ promote }) => {
      const challenge = await lockChallenge(client);
      if (!isUsable(challenge)) {
        return { kind: "challenge_expired" } as const;
      }
      await promote(challenge.staffUserId);
      const account = await readAccount(client, challenge.staffUserId);
      // Stryker disable next-line ConditionalExpression: unreachable: a challenge cannot outlive its user (the foreign key cascades)
      if (account === undefined || account.status !== "active") {
        return { kind: "challenge_expired" } as const;
      }
      const judged = await judgeCode(deps, client, challenge, account, input.code, caller);
      if (judged.kind !== "ok") {
        return judged;
      }
      if (!(await consumeChallenge(client, challenge.id))) {
        return { kind: "challenge_expired" } as const;
      }
      await clearKey(client, BUCKETS.signInCodeWait, deps.keys.emailKey(account.email));
      await openSession(
        client,
        {
          staffUserId: account.id,
          tokenHash: session.hash,
          surface: sessionSurface(input.surface, account),
        },
        caller,
      );
      return { kind: "signed_in", sessionToken: session.token, account } as const;
    }),
  );
  if (outcome.kind === "signed_in") {
    say(deps, caller, "staff.session_opened", { user: outcome.account.id });
    // Not awaited: sending mail must not hold up the sign-in. Failures are caught and logged inside.
    void alertAdminSignIn(deps, outcome.account, caller);
  } else if (outcome.kind === "invalid_code") {
    say(deps, caller, "staff.code_failed", { attemptsLeft: outcome.attemptsLeft });
  } else if (outcome.kind === "throttled") {
    say(deps, caller, "staff.throttled", { step: "code" });
  }
  return outcome;
}

/** Tells a platform admin (and the security mailbox) about a new session. A failed alert is logged, not fatal. */
async function alertAdminSignIn(
  deps: SignInDeps,
  account: PublicAccount,
  caller: Caller,
): Promise<void> {
  if (account.platformRole !== "admin") {
    return;
  }
  const content = newSignInAlertEmail({
    at: new Date(),
    userAgent: caller.userAgent,
    lang: caller.lang,
  });
  const recipients = [account.email, deps.securityAlertEmail].filter(
    (address): address is string => address !== undefined,
  );
  for (const to of recipients) {
    try {
      await deps.email.send({ to, ...content });
    } catch (error) {
      say(deps, caller, "staff.alert_failed", { reason: reasonOf(error) });
    }
  }
}

type Resending =
  | Exclude<ResendResult, { kind: "resent" | "email_unavailable" }>
  | Readonly<{ kind: "resending"; to: string; code: string }>;

/**
 * Counts and records one resend per client address in `bucket`, before the token is looked up, so unknown tokens count
 * too. Shared by the sign-in and sign-up resends, each with its own bucket and limit.
 */
export async function admitResend(
  deps: Pick<SignInDeps, "pool" | "keys">,
  caller: Caller,
  bucket: Bucket,
  limit: Limit,
): Promise<Throttled | undefined> {
  const address = deps.keys.addressKey(addressBucket(caller.address));
  return withConnection(deps.pool, (client) =>
    withRequestContext(client, {}, async () => {
      if (!(await tryLock(client, address, bucket))) {
        return { kind: "throttled", retryAfterSeconds: 1 } as const;
      }
      const recent = await countRecent(client, bucket, address, limit.windowSeconds);
      if (recent.count >= limit.max) {
        return { kind: "throttled", retryAfterSeconds: recent.retryAfterSeconds } as const;
      }
      await record(client, bucket, address);
      return undefined;
    }),
  );
}

async function resend(
  deps: SignInDeps,
  input: { challengeToken: string },
  caller: Caller,
): Promise<StaffResendResult> {
  const throttled = await admitResend(
    deps,
    caller,
    BUCKETS.signInResendAddress,
    L.signInResendsPerAddress,
  );
  if (throttled !== undefined) {
    say(deps, caller, "staff.throttled", { step: "resend" });
    return throttled;
  }
  const tokenHash = hashToken(input.challengeToken);
  const prepared = await withConnection(deps.pool, (client) =>
    withPreIdentityContext(
      client,
      { kind: "challenge", tokenHash },
      async ({ promote }): Promise<Resending> => {
        const challenge = await lockChallenge(client);
        if (!isUsable(challenge)) {
          return { kind: "challenge_expired" };
        }
        // Stryker disable next-line ConditionalExpression,EqualityOperator,BlockStatement: defence in depth: replaceCode also refuses a fourth resend and the caller maps that to the same answer
        if (challenge.resends >= L.maxResends) {
          return { kind: "resend_limit" };
        }
        // Stryker disable next-line EqualityOperator: equivalent: fractional seconds from the database clock are never exactly 60
        if (challenge.secondsSinceSent < L.resendSpacingSeconds) {
          return {
            kind: "resend_too_soon",
            retryAfterSeconds: Math.ceil(L.resendSpacingSeconds - challenge.secondsSinceSent),
          };
        }
        await promote(challenge.staffUserId);
        const account = await readAccount(client, challenge.staffUserId);
        // Stryker disable next-line ConditionalExpression: unreachable: a challenge cannot outlive its user (the foreign key cascades)
        if (account === undefined || account.status !== "active") {
          return { kind: "challenge_expired" };
        }
        const code = generateCode();
        if (!(await replaceCode(client, challenge.id, deps.keys.codeHash(challenge.id, code)))) {
          return { kind: "resend_limit" };
        }
        await record(client, BUCKETS.signInCodeWait, deps.keys.emailKey(account.email));
        return { kind: "resending", to: account.email, code };
      },
    ),
  );
  if (prepared.kind !== "resending") {
    return prepared;
  }
  return (await deliverCode(deps, caller, prepared.to, prepared.code, input.challengeToken))
    ? { kind: "resent" }
    : { kind: "email_unavailable" };
}

/** The staff sign-in flow: password, then the emailed code, with every failure returned as a value. */
export function createSignIn(deps: SignInDeps): SignIn {
  return {
    passwordStep: (input, caller) => passwordStep(deps, input, caller),
    codeStep: (input, caller) => codeStep(deps, input, caller),
    resend: (input, caller) => resend(deps, input, caller),
  };
}
