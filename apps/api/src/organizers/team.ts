import type { PoolClient } from "pg";
import { recordAudit } from "#src/audit/record";
import { inviteEmail } from "#src/auth/email/templates";
import { generateToken } from "#src/auth/keys";
import { AUTH_LIMITS } from "#src/auth/limits";
import { isPlausibleEmail, normalizeEmail } from "#src/auth/normalize";
import { takeOutboundMail } from "#src/auth/outbound";
import type { PasswordDeps } from "#src/auth/password-reset";
import { reasonOf, say, type Caller } from "#src/auth/sign-in";
import { BUCKETS, countRecent, record, tryLock } from "#src/auth/throttle";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import { onlyRow } from "#src/db/rows";
import { tellOwners } from "#src/organizers/owner-notices";
import type { OrganizerContext } from "#src/organizers/store";
import { teamSeat } from "#src/organizers/store";

/**
 * Who acts: the signed-in owner (or member), their own session's hash, and the organizer from the URL, checked by the
 * scope's hook.
 */
export type Actor = OrganizerContext & Readonly<{ email: string; tokenHash: string }>;

export type InviteResult =
  | Readonly<{ kind: "invited"; id: string }>
  | Readonly<{
      kind:
        | "invalid_email"
        | "self"
        | "already_member"
        | "invalid_scope"
        | "mail_cap"
        | "owner_only"
        | "pending_full"
        | "reauth_required";
    }>
  | Readonly<{ kind: "email_unavailable" }>
  | Readonly<{ kind: "throttled"; retryAfterSeconds: number }>;

/** An invite to send: the role, an optional event limit, and the language of the page the link opens. */
export type InviteInput = Readonly<{
  email: string;
  role: "editor" | "owner";
  eventScope?: readonly string[] | undefined;
  lang: "ar" | "en";
}>;

export type ChangeResult =
  | Readonly<{ kind: "done" }>
  | Readonly<{
      kind: "not_found" | "owner_only" | "owner_required" | "invalid_scope" | "reauth_required";
    }>;

export type Team = Readonly<{
  invite: (actor: Actor, input: InviteInput, caller: Caller) => Promise<InviteResult>;
  cancelInvite: (actor: Actor, inviteId: string, caller: Caller) => Promise<ChangeResult>;
  setScope: (
    actor: Actor,
    staffUserId: string,
    eventScope: readonly string[] | null,
    caller: Caller,
  ) => Promise<ChangeResult>;
  remove: (actor: Actor, staffUserId: string, caller: Caller) => Promise<ChangeResult>;
  leave: (actor: Actor, role: "owner" | "editor", caller: Caller) => Promise<ChangeResult>;
}>;

const L = AUTH_LIMITS;
const CHECK_VIOLATION = "23514";

const inContext = <T>(deps: PasswordDeps, actor: Actor, work: (client: PoolClient) => Promise<T>) =>
  withConnection(deps.pool, (client) =>
    withRequestContext(client, teamSeat(actor), () => work(client)),
  );

/** A step for the present owner alone. The database refuses it (QE403) when the organizer changed hands meanwhile. */
async function asOwner<T>(
  deps: PasswordDeps,
  actor: Actor,
  work: (client: PoolClient) => Promise<T>,
): Promise<T | Readonly<{ kind: "owner_only" }>> {
  try {
    return await inContext(deps, actor, work);
  } catch (error) {
    if ((error as { code?: string }).code === "QE403") {
      return { kind: "owner_only" };
    }
    throw error;
  }
}

async function scopeIsValid(
  client: PoolClient,
  organizerId: string,
  scope: readonly string[] | null | undefined,
): Promise<boolean> {
  if (scope === undefined || scope === null) {
    return true;
  }
  const unique = [...new Set(scope)];
  // Stryker disable next-line ConditionalExpression,BlockStatement,BooleanLiteral: defence in depth: the routes refuse an empty list
  if (unique.length === 0) {
    return false;
  }
  const { rows } = await client.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM event WHERE organizer_id = $1 AND id = ANY($2::uuid[])",
    [organizerId, unique],
  );
  return rows[0]?.n === unique.length;
}

type Admitted =
  | Readonly<{ kind: "admitted"; organizerName: string; counted: Buffer }>
  | Exclude<InviteResult, { kind: "invited" | "email_unavailable" }>;

/**
 * The pending and daily caps, once the organizer's facts and today's count are read. Waiting does not empty a full list
 * of pending invites; cancelling one does, so it gets its own answer, checked first.
 */
export function capRefusal(
  fact: Readonly<{ pending: number; activated: boolean }>,
  today: Readonly<{ count: number; retryAfterSeconds: number }>,
): Admitted | undefined {
  if (fact.pending >= L.invitesPending) {
    return { kind: "pending_full" };
  }
  const perDay = fact.activated ? L.invitesPerDay.activated : L.invitesPerDay.notActivated;
  return today.count >= perDay
    ? { kind: "throttled", retryAfterSeconds: today.retryAfterSeconds }
    : undefined;
}

/**
 * The checks before an invite exists: the event limit, membership, pending and daily caps. `counted` is the key this
 * organizer's invites are counted under, once there is one to count.
 */
async function admitInvite(
  deps: PasswordDeps,
  client: PoolClient,
  actor: Actor,
  input: InviteInput,
): Promise<Admitted> {
  if (!(await scopeIsValid(client, actor.organizerId, input.eventScope))) {
    return { kind: "invalid_scope" };
  }
  const member = await client.query<{ role: string }>(
    "SELECT role FROM team_members() WHERE email = $1",
    [input.email],
  );
  if (member.rows.length > 0 && input.role === "editor") {
    return { kind: "already_member" };
  }
  const key = deps.keys.organizerKey(actor.organizerId);
  if (!(await tryLock(client, key))) {
    return { kind: "throttled", retryAfterSeconds: 1 };
  }
  const facts = await client.query<{ name: string; pending: number; activated: boolean }>(
    `SELECT o.name,
            (SELECT count(*)::int FROM organizer_invite i WHERE i.organizer_id = o.id AND i.expires_at > now()) AS pending,
            EXISTS (SELECT 1 FROM event e WHERE e.organizer_id = o.id AND e.status <> 'draft') AS activated
     FROM organizer o WHERE o.id = $1`,
    [actor.organizerId],
  );
  const fact = facts.rows[0];
  // Stryker disable next-line ConditionalExpression,BlockStatement,ObjectLiteral,StringLiteral: unreachable: the scope's hook found this organizer's membership
  if (fact === undefined) {
    return { kind: "throttled", retryAfterSeconds: 1 };
  }
  const today = await countRecent(
    client,
    BUCKETS.inviteOrganizer,
    key,
    L.invitesPerDay.windowSeconds,
  );
  const capped = capRefusal(fact, today);
  if (capped !== undefined) {
    return capped;
  }
  return { kind: "admitted", organizerName: fact.name, counted: key };
}

type NewInvite = InviteInput & Readonly<{ tokenHash: string }>;

/** Writes an editor's invite, in place of an earlier one to the same address. @returns its id. */
async function inviteEditor(
  client: PoolClient,
  actor: Actor,
  input: NewInvite,
  caller: Caller,
): Promise<string> {
  await client.query("DELETE FROM organizer_invite WHERE organizer_id = $1 AND email = $2", [
    actor.organizerId,
    input.email,
  ]);
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO organizer_invite (organizer_id, email, role, event_scope, token_hash, invited_by, expires_at)
     VALUES ($1, $2, 'editor', $3::uuid[], decode($4, 'hex'), $5, now() + make_interval(secs => $6)) RETURNING id`,
    [
      actor.organizerId,
      input.email,
      input.eventScope === undefined ? null : [...new Set(input.eventScope)],
      input.tokenHash,
      actor.staffUserId,
      L.inviteValiditySeconds,
    ],
  );
  const { id } = onlyRow(rows, "organizer_invite");
  await recordAudit(client, {
    actor: { type: "staff", id: actor.staffUserId },
    action: "organizer.member.invite",
    target: { type: "organizer_invite", id },
    organizerId: actor.organizerId,
    after: { role: "editor", limitedToEvents: input.eventScope?.length ?? null },
    requestId: caller.requestId,
  });
  return id;
}

/**
 * Writes the next owner's invite, in place of an earlier one, and its audit entry (`owner_invite`): the database takes it
 * from the owner's fresh session only (ADR-859). @returns its id, or undefined when the session is not fresh.
 */
async function inviteOwner(
  client: PoolClient,
  actor: Actor,
  input: NewInvite,
  caller: Caller,
): Promise<string | undefined> {
  const { rows } = await client.query<{ invite_id: string | null }>(
    "SELECT invite_id FROM owner_invite(decode($1, 'hex'), $2, $3, decode($4, 'hex'), $5, $6)",
    [
      actor.tokenHash,
      actor.organizerId,
      input.email,
      input.tokenHash,
      L.inviteValiditySeconds,
      caller.requestId ?? null,
    ],
  );
  return onlyRow(rows, "owner_invite").invite_id ?? undefined;
}

/** Invites an editor (with an optional event limit) or the next owner. Re-inviting an email replaces its invite. */
async function invite(
  deps: PasswordDeps,
  actor: Actor,
  input: InviteInput,
  caller: Caller,
): Promise<InviteResult> {
  const email = normalizeEmail(input.email);
  if (!isPlausibleEmail(email)) {
    return { kind: "invalid_email" };
  }
  if (email === normalizeEmail(actor.email)) {
    return { kind: "self" };
  }
  const token = generateToken();
  const opened = await asOwner(deps, actor, async (client) => {
    const admitted = await admitInvite(deps, client, actor, { ...input, email });
    if (admitted.kind !== "admitted") {
      return admitted;
    }
    const write = input.role === "owner" ? inviteOwner : inviteEditor;
    const id = await write(client, actor, { ...input, email, tokenHash: token.hash }, caller);
    if (id === undefined) {
      return { kind: "reauth_required" } as const;
    }
    await record(client, BUCKETS.inviteOrganizer, admitted.counted);
    return { kind: "opened", id, organizerName: admitted.organizerName } as const;
  });
  if (opened.kind !== "opened") {
    return opened;
  }
  return sendInvite(
    deps,
    actor,
    { ...opened, email, role: input.role, token: token.token, lang: input.lang },
    caller,
  );
}

/** Emails the invite; when it cannot go out (budget spent, senders down) the invite is removed again. */
async function sendInvite(
  deps: PasswordDeps,
  actor: Actor,
  sent: {
    lang: "ar" | "en";
    id: string;
    organizerName: string;
    email: string;
    role: "editor" | "owner";
    token: string;
  },
  caller: Caller,
): Promise<InviteResult> {
  // An invite that never went out is removed again, and the history says why.
  const drop = () =>
    inContext(deps, actor, async (client) => {
      await client.query("DELETE FROM organizer_invite WHERE id = $1", [sent.id]);
      await recordAudit(client, {
        actor: { type: "staff", id: actor.staffUserId },
        action: "organizer.member.invite_cancel",
        target: { type: "organizer_invite", id: sent.id },
        organizerId: actor.organizerId,
        after: { reason: "not_sent" },
        requestId: caller.requestId,
      });
    });
  if (!(await takeOutboundMail(deps.pool))) {
    say(deps, caller, "staff.outbound_cap", { step: "invite" });
    await drop();
    return { kind: "mail_cap" };
  }
  try {
    await deps.email.send({
      to: sent.email,
      ...inviteEmail({
        organizerName: sent.organizerName,
        role: sent.role,
        linkFor: (language) => `${deps.dashboardOrigin}/${language}/invite#token=${sent.token}`,
        validForDays: L.inviteValiditySeconds / 86_400,
        lang: sent.lang,
      }),
    });
  } catch (error) {
    say(deps, caller, "staff.email_unavailable", { reason: reasonOf(error), step: "invite" });
    await drop();
    return { kind: "email_unavailable" };
  }
  say(deps, caller, "staff.invite_sent", { user: actor.staffUserId });
  if (sent.role === "owner") {
    const change = { step: "invited", owner: actor.email, invited: sent.email } as const;
    tellOwners(deps, { id: actor.organizerId, name: sent.organizerName }, change, caller);
  }
  return { kind: "invited", id: sent.id };
}

async function cancelInvite(
  deps: PasswordDeps,
  actor: Actor,
  inviteId: string,
  caller: Caller,
): Promise<ChangeResult> {
  return inContext(deps, actor, async (client) => {
    const { rowCount } = await client.query(
      "DELETE FROM organizer_invite WHERE id = $1 AND organizer_id = $2",
      [inviteId, actor.organizerId],
    );
    if (rowCount !== 1) {
      return { kind: "not_found" } as const;
    }
    await recordAudit(client, {
      actor: { type: "staff", id: actor.staffUserId },
      action: "organizer.member.invite_cancel",
      target: { type: "organizer_invite", id: inviteId },
      organizerId: actor.organizerId,
      requestId: caller.requestId,
    });
    return { kind: "done" } as const;
  });
}

/** Limits an editor to chosen events, or lifts the limit (null). The owner has no limit to set. */
async function setScope(
  deps: PasswordDeps,
  actor: Actor,
  staffUserId: string,
  eventScope: readonly string[] | null,
  caller: Caller,
): Promise<ChangeResult> {
  return inContext(deps, actor, async (client) => {
    if (!(await scopeIsValid(client, actor.organizerId, eventScope))) {
      return { kind: "invalid_scope" } as const;
    }
    let rowCount: number | null;
    try {
      ({ rowCount } = await client.query(
        `UPDATE organizer_member SET event_scope = $3::uuid[]
         WHERE organizer_id = $1 AND staff_user_id = $2 AND role = 'editor'`,
        [actor.organizerId, staffUserId, eventScope === null ? null : [...new Set(eventScope)]],
      ));
      // Stryker disable next-line all: defence in depth: scopeIsValid already refused what the trigger would
    } catch (error) {
      // Stryker disable next-line all: defence in depth: scopeIsValid already refused these
      if ((error as { code?: string }).code === CHECK_VIOLATION) {
        return { kind: "invalid_scope" } as const;
      }
      throw error;
    }
    if (rowCount !== 1) {
      return { kind: "not_found" } as const;
    }
    await recordAudit(client, {
      actor: { type: "staff", id: actor.staffUserId },
      action: "organizer.member.scope",
      target: { type: "staff_user", id: staffUserId },
      organizerId: actor.organizerId,
      after: { limitedToEvents: eventScope?.length ?? null },
      requestId: caller.requestId,
    });
    return { kind: "done" } as const;
  });
}

/**
 * The owner removes an editor (`remove_member`): at once, or from a fresh session only when the person once owned the
 * organizer (ADR-859), who is then told, as the owner is.
 */
async function removeMember(
  deps: PasswordDeps,
  actor: Actor,
  staffUserId: string,
  caller: Caller,
): Promise<ChangeResult> {
  const answer = await asOwner(deps, actor, async (client) => {
    const { rows } = await client.query<{
      kind: "removed" | "not_found" | "reauth_required";
      name: string;
      former: string | null;
    }>(
      `SELECT outcome AS kind, org_name AS name, former_owner AS former
       FROM remove_member(decode($1, 'hex'), $2, $3, $4)`,
      [actor.tokenHash, actor.organizerId, staffUserId, caller.requestId ?? null],
    );
    return onlyRow(rows, "remove_member");
  });
  if (answer.kind !== "removed") {
    return { kind: answer.kind };
  }
  const { name, former } = answer;
  if (former !== null) {
    const change = { step: "removed", owner: actor.email, former } as const;
    tellOwners(deps, { id: actor.organizerId, name }, change, caller);
  }
  return { kind: "done" };
}

/**
 * The caller leaves the team. The entry is written before the row goes: once the membership is gone, the database no
 * longer lets the person write in the organizer's name.
 */
async function leaveTeam(deps: PasswordDeps, actor: Actor, caller: Caller): Promise<ChangeResult> {
  return inContext(deps, actor, async (client) => {
    const { rows } = await client.query(
      `SELECT 1 FROM organizer_member
       WHERE organizer_id = $1 AND staff_user_id = $2 AND role = 'editor'`,
      [actor.organizerId, actor.staffUserId],
    );
    if (rows.length !== 1) {
      return { kind: "not_found" } as const;
    }
    await recordAudit(client, {
      actor: { type: "staff", id: actor.staffUserId },
      action: "organizer.member.leave",
      target: { type: "staff_user", id: actor.staffUserId },
      organizerId: actor.organizerId,
      requestId: caller.requestId,
    });
    const { rowCount } = await client.query(
      "DELETE FROM organizer_member WHERE organizer_id = $1 AND staff_user_id = $2 AND role = 'editor'",
      [actor.organizerId, actor.staffUserId],
    );
    // The row changed since it was read (an ownership transfer): throwing rolls the entry back with it.
    if (rowCount !== 1) {
      throw new Error("The member changed while leaving; nothing was removed.");
    }
    return { kind: "done" } as const;
  });
}

/** The organizer team, managed by its owner; editors may only leave (FR-1011–1013, FR-1724, FR-1723). */
export function createTeam(deps: PasswordDeps): Team {
  return {
    invite: (actor, input, caller) => invite(deps, actor, input, caller),
    cancelInvite: (actor, inviteId, caller) => cancelInvite(deps, actor, inviteId, caller),
    setScope: (actor, staffUserId, scope, caller) =>
      setScope(deps, actor, staffUserId, scope, caller),
    remove: async (actor, staffUserId, caller) =>
      staffUserId === actor.staffUserId
        ? { kind: "owner_required" }
        : removeMember(deps, actor, staffUserId, caller),
    leave: async (actor, role, caller) =>
      role === "owner" ? { kind: "owner_required" } : leaveTeam(deps, actor, caller),
  };
}
