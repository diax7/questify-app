import { randomBytes } from "node:crypto";
import type { Client } from "pg";
import { recordAudit } from "#src/audit/record";
import { normalizeEmail } from "#src/auth/normalize";
import { hashPassword } from "#src/auth/password";
import {
  checkedNote,
  inTransaction,
  isLastActiveAdmin,
  lockAdmins,
  type RoleChangeNote,
} from "#src/auth/staff-admin";

/**
 * A dashboard or console account's own data, read out or erased when its owner asks (Q-445; RUNBOOK "A staff member asks
 * for their data"). Run by hand through `staff.cjs export` and `staff.cjs erase`, with the database owner's connection.
 */

/** Ends in a name that can never receive mail (RFC 2606), so an erased account is recognised and never written to. */
export const ERASED_DOMAIN = "deleted.invalid";

type Account = Readonly<{ id: string; email: string }>;

async function accountOf(owner: Client, rawEmail: string, lock: "" | "FOR UPDATE") {
  const email = normalizeEmail(rawEmail);
  const { rows } = await owner.query<Account>(
    `SELECT id, email FROM staff_user WHERE email = $1 ${lock}`,
    [email],
  );
  const account = rows[0];
  if (account === undefined) throw new Error(`No staff account has the email ${email}.`);
  return account;
}

/** One statement and what its `$1` is: the account's id or its email. */
type Statement = readonly [key: keyof Account, sql: string];

/** What is stored about the person, one read a part. */
const PARTS = {
  account: ["id", "SELECT email, platform_role, status, created_at FROM staff_user WHERE id = $1"],
  teams: [
    "id",
    `SELECT o.name AS organizer, m.role, m.event_scope AS events, m.created_at
     FROM organizer_member m JOIN organizer o ON o.id = m.organizer_id
     WHERE m.staff_user_id = $1 ORDER BY m.created_at`,
  ],
  accepted: [
    "id",
    `SELECT o.name AS organizer, a.document, a.version, a.accepted_at
     FROM organizer_acceptance a JOIN organizer o ON o.id = a.organizer_id
     WHERE a.accepted_by = $1 ORDER BY a.accepted_at`,
  ],
  invitesToThem: [
    "email",
    `SELECT o.name AS organizer, i.role, i.created_at, i.expires_at
     FROM organizer_invite i JOIN organizer o ON o.id = i.organizer_id
     WHERE i.email = $1 ORDER BY i.created_at`,
  ],
  emailChanges: [
    "id",
    `SELECT old_email, new_email, state, created_at, closed_at FROM staff_email_change
     WHERE staff_user_id = $1 ORDER BY created_at`,
  ],
  sessions: [
    "id",
    `SELECT created_at, last_seen_at, revoked_at, ip, user_agent, surface FROM staff_session
     WHERE staff_user_id = $1 ORDER BY created_at`,
  ],
  actions: [
    "id",
    `SELECT l.at, l.action, l.target_type, o.name AS organizer
     FROM audit_log l LEFT JOIN organizer o ON o.id = l.organizer_id
     WHERE l.actor_id = $1 AND l.actor_type IN ('staff', 'admin') ORDER BY l.id`,
  ],
} as const satisfies Record<string, Statement>;

export type StaffData = Readonly<Record<keyof typeof PARTS, readonly unknown[]>>;

/**
 * Everything stored about a staff member, without what would open their account (hashes) or name anyone else.
 *
 * @throws Error when no account has the email.
 */
export async function staffData(owner: Client, rawEmail: string): Promise<StaffData> {
  const account = await accountOf(owner, rawEmail, "");
  const data = {} as Record<keyof typeof PARTS, readonly unknown[]>;
  for (const part of Object.keys(PARTS) as (keyof typeof PARTS)[]) {
    const [key, sql] = PARTS[part];
    data[part] = (await owner.query(sql, [account[key]])).rows;
  }
  return data;
}

/** The organizers they own, with their memberships locked: ownership cannot move to them while they are erased. */
async function owned(owner: Client, id: string): Promise<string[]> {
  const { rows } = await owner.query<{ name: string; role: string }>(
    `SELECT o.name, m.role FROM organizer_member m JOIN organizer o ON o.id = m.organizer_id
     WHERE m.staff_user_id = $1 ORDER BY o.name FOR UPDATE OF m`,
    [id],
  );
  return rows.filter((row) => row.role === "owner").map((row) => row.name);
}

/** What goes with the person. */
const DELETED: readonly Statement[] = [
  ["id", "DELETE FROM organizer_member WHERE staff_user_id = $1"],
  ["id", "DELETE FROM staff_session WHERE staff_user_id = $1"],
  ["id", "DELETE FROM staff_login_challenge WHERE staff_user_id = $1"],
  ["id", "DELETE FROM staff_password_reset WHERE staff_user_id = $1"],
  ["id", "DELETE FROM staff_email_change WHERE staff_user_id = $1"],
  ["email", "DELETE FROM organizer_invite WHERE email = $1"],
  ["email", "DELETE FROM staff_signup WHERE email = $1"],
];

/**
 * Erases a staff member for good, in one transaction with its audit entry. The row stays without the person, because the
 * history of the events and of the console names it by id: its email becomes `deleted-<start of the id>@deleted.invalid`, nobody knows
 * its password, it has no role and is disabled. Teams, sessions, codes, links and invites sent to the address are deleted.
 *
 * @throws Error when no account has the email, when it is the last active platform admin, when it owns an organizer
 *   (named in the message; every organizer has one owner), or when the reason or the operator is missing. Nothing has
 *   changed then.
 */
export async function eraseStaff(
  owner: Client,
  rawEmail: string,
  note: RoleChangeNote,
): Promise<Readonly<{ id: string }>> {
  const { reason, by } = checkedNote(note);
  const passwordHash = await hashPassword(randomBytes(32).toString("base64url"));
  return inTransaction(owner, async () => {
    const admins = await lockAdmins(owner);
    const account = await accountOf(owner, rawEmail, "FOR UPDATE");
    const { id, email } = account;
    if (isLastActiveAdmin(admins, id)) {
      throw new Error(
        `${email} is the last active platform admin; grant the role to another account first.`,
      );
    }
    const organizers = await owned(owner, id);
    if (organizers.length > 0) {
      throw new Error(
        `${email} owns ${organizers.join(", ")}; transfer the ownership first (Team).`,
      );
    }
    for (const [key, sql] of DELETED) await owner.query(sql, [account[key]]);
    await owner.query(
      `UPDATE staff_user SET email = 'deleted-' || left(id::text, 8) || '@${ERASED_DOMAIN}', password_hash = $2,
              platform_role = 'none', status = 'disabled' WHERE id = $1`,
      [id, passwordHash],
    );
    await recordAudit(owner, {
      actor: { type: "system" },
      action: "staff.erase",
      target: { type: "staff_user", id },
      after: { reason, by },
    });
    return { id };
  });
}
