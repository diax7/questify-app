import {
  DEFAULT_PAGE_SIZE,
  type AdminLog,
  type AdminLogEntry,
  type AdminLogQuery,
} from "@questify/shared";
import type { Pool, PoolClient } from "pg";
import { recordAudit } from "#src/audit/record";
import { door, type Admin } from "#src/console/doors";
import { REASON_ACTIONS } from "#src/console/organizers";

/**
 * The Admin log (ruling R5, C-08): what Questify's own people did, newest first. An entry is theirs when an admin wrote
 * it, or when it was made inside an organizer's event through a support grant (stored as `staff` with the grant's id,
 * ADR-408). It answers who, what, on which thing, when and the reason they typed; never the values before and after.
 */

/**
 * The kinds of target whose id is a key of our own code or catalog. Every other id is shown only when it is a uuid or a
 * number: the lists of refused and allowed words keep the word itself there, which can be abuse or a name.
 */
const KEYED_TARGETS: ReadonlySet<string> = new Set([
  "achievement",
  "daily_cadence",
  "event_template",
  "help_article",
  "item",
  "legal_document",
  "level_title",
  "message_template",
  "platform_setting",
  "support_contact",
  "translation",
  "word_guess_list",
  "xp_level",
]);
const PLAIN_ID = /^([0-9]+|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

/** The id of what an entry was about, or null when showing it would show a word or a name. */
export const targetIdOf = (type: string, id: string | null): string | null =>
  id !== null && (KEYED_TARGETS.has(type) || PLAIN_ID.test(id)) ? id : null;

/**
 * The actions whose typed reason the log shows: those about an organizer, an event, an item or a staff session. A
 * reason typed about a player (a ban, an erasure) can name them, so it stays on that player's own page.
 */
const LOG_REASONS: readonly string[] = [
  ...REASON_ACTIONS,
  "support.opened",
  "staff.session.force_end",
  "staff.session.end_all",
];

/** An entry that only says an admin looked at something. Opening a player's phone or email is not counted as one. */
const ONLY_A_VIEW = `(a.action <> 'console.player_contact_read'
  AND a.action ~ '^(console\\.[a-z_]+_read|console\\.players_search|marketing\\.consent_read|support\\.viewed)$')`;

/** Plain looks are left out unless the admin asks for them, by the switch or by naming an action. */
const withViews = (query: AdminLogQuery): boolean =>
  query.views === "1" || query.action !== undefined;

type Name = Readonly<{ ar: string | null; en: string | null }>;
type Row = Readonly<{
  id: string;
  at: Date;
  actor_id: string;
  admin: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  organizer_id: string | null;
  organizer: string | null;
  event_id: string | null;
  event: Name | null;
  reason: string | null;
  support: boolean;
}>;

/**
 * The newest entries that pass the filters, at most `limit` of them, read in the admin's seat (the admin branches of the
 * row rules are the second wall). The first line of the WHERE is the predicate of `audit_log_admin_idx` (0220).
 */
async function adminWork(client: PoolClient, query: AdminLogQuery, limit: number): Promise<Row[]> {
  const { rows } = await client.query<Row>(
    `SELECT a.id::text AS id, a.at, a.actor_id, s.email AS admin, a.action, a.target_type, a.target_id,
            a.organizer_id, o.name AS organizer, a.event_id,
            CASE WHEN e.id IS NOT NULL THEN jsonb_build_object('ar', e.name_ar, 'en', e.name_en) END AS event,
            CASE WHEN a.action = ANY ($1::text[])
                 THEN coalesce(a.after ->> 'reason', a.after ->> 'reasonCode') END AS reason,
            a.support_grant_id IS NOT NULL AS support
     FROM audit_log a
     LEFT JOIN staff_user s ON s.id = a.actor_id
     LEFT JOIN organizer o ON o.id = a.organizer_id
     LEFT JOIN event e ON e.id = a.event_id
     WHERE (a.actor_type = 'admin' OR a.support_grant_id IS NOT NULL)
       AND ($2::boolean OR NOT ${ONLY_A_VIEW})
       AND ($3::uuid IS NULL OR a.actor_id = $3)
       AND ($4::uuid IS NULL OR a.organizer_id = $4)
       AND ($5::uuid IS NULL OR a.event_id = $5)
       AND ($6::text IS NULL OR a.action = $6)
       AND ($7::date IS NULL OR a.at >= $7::date::timestamp AT TIME ZONE 'Asia/Riyadh')
       AND ($8::date IS NULL OR a.at < ($8::date + 1)::timestamp AT TIME ZONE 'Asia/Riyadh')
       AND ($9::bigint IS NULL OR a.id < $9)
     ORDER BY a.id DESC
     LIMIT $10`,
    [
      LOG_REASONS,
      withViews(query),
      query.adminId ?? null,
      query.organizerId ?? null,
      query.eventId ?? null,
      query.action ?? null,
      query.from ?? null,
      query.to ?? null,
      query.cursor ?? null,
      limit,
    ],
  );
  return rows;
}

const organizerOf = (row: Row): AdminLogEntry["organizer"] =>
  row.organizer_id === null || row.organizer === null
    ? null
    : { id: row.organizer_id, name: row.organizer };

const eventOf = (row: Row): AdminLogEntry["event"] =>
  row.event_id === null || row.event === null ? null : { id: row.event_id, name: row.event };

const entryOf = (row: Row): AdminLogEntry => ({
  id: row.id,
  at: row.at.toISOString(),
  admin: row.admin === null ? null : { id: row.actor_id, name: row.admin },
  action: row.action,
  target: { type: row.target_type, id: targetIdOf(row.target_type, row.target_id) },
  organizer: organizerOf(row),
  event: eventOf(row),
  reason: row.reason,
  support: row.support,
});

/**
 * One page of the Admin log. It names admins, so each page read writes its own entry with the filters that were used
 * and never what was shown. That entry is a view, so by default the log does not fill with readings of itself.
 */
export function readAdminLog(
  pool: Pool,
  admin: Admin,
  query: AdminLogQuery,
  requestId: string,
): Promise<AdminLog> {
  return door(pool, admin, async (client) => {
    const size = query.limit ?? DEFAULT_PAGE_SIZE;
    const rows = await adminWork(client, query, size + 1);
    await recordAudit(client, {
      actor: { type: "admin", id: admin.id },
      action: "console.activity_read",
      target: { type: "audit_log" },
      after: { ...query },
      requestId,
    });
    const page = rows.slice(0, size);
    return {
      entries: page.map(entryOf),
      next: rows.length > size ? (page.at(-1)?.id ?? null) : null,
    };
  });
}

/** What admins did last, for the overview: what happened and where, never who did it, to whom, or why. */
export async function lastAdminWork(
  client: PoolClient,
  limit: number,
): Promise<Pick<AdminLogEntry, "id" | "at" | "action" | "event" | "organizer">[]> {
  const rows = await adminWork(client, {}, limit);
  return rows.map((row) => ({
    id: row.id,
    at: row.at.toISOString(),
    action: row.action,
    event: eventOf(row),
    organizer: organizerOf(row),
  }));
}
