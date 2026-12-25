import {
  decodeCursor,
  encodeCursor,
  HISTORY_FIELDS,
  type EventHistoryEntry,
  type EventHistoryPage,
} from "@questify/shared";
import type { Pool } from "pg";
import { z } from "zod";
import { invalidRequest } from "#src/auth/http-errors";
import { inEvent, type SetDone } from "#src/change-sets/change-sets";
import type { Actor } from "#src/events/events";

// Explicitly opt in event-building actions. Support access, account changes, player data and
// operational notes belong to the private audit, even if a future writer adds an event id.
const ACTIONS = [
  "event.create",
  "event.update",
  "event.duplicate",
  "event.template",
  "event.end",
  "event.names.update",
  "event.texts.update",
  "event.branding.update",
  "event.layout.update",
  "event.terms.update",
  "event.focus_set",
  "event.join_fields.update",
  "event.join_rules.update",
  "event.features.update",
  "event.shop.update",
  "event.streak_set",
  "event.rank_prizes",
  "event.rules",
  "event.activation.request",
  "event.activation.withdraw",
  "event.results_confirmed",
  "event.results_revealed",
  "category.create",
  "category.update",
  "category.delete",
  "category.reorder",
  "category.audience",
  "quest.create",
  "quest.update",
  "quest.delete",
  "quest.reorder",
  "quest.points_past",
  "quest.qr_regenerate",
  "quest.step_qr_regenerate",
  "quest.pause",
  "quest.resume",
  "quest.flash_launch",
  "quest.flash_end",
  "quest.poll_send",
  "quest.poll_close",
  "quest_item.create",
  "quest_item.update",
  "quest_item.remove",
  "reward.create",
  "reward.update",
  "reward.remove",
  "reward.codes.add",
  "reward.audience",
  "rank_prize.create",
  "rank_prize.update",
  "rank_prize.remove",
  "change_set.create",
  "change_set.apply",
  "change_set.close",
  "session.save",
  "session.import",
  "session.delete",
  "session.registration",
  "map.save",
  "map.order",
  "map.pin_save",
  "map.pin_delete",
  "map.delete",
  "sponsor.save",
  "sponsor.delete",
  "sponsor.tag",
  "announcement.send",
  "announcement.cancel",
  "big_screen.update",
  "photo_wall.update",
  "boost.create",
  "boost.update",
  "boost.delete",
  "boost.end",
  "community.goal_create",
  "community.goal_update",
  "community.goal_delete",
  "souvenir.create",
  "souvenir.update",
  "souvenir.activate",
  "souvenir.stop",
  "souvenir.delete",
];

const PAGE_SIZE = 25;

function beforeId(cursor: string | undefined): string | null {
  if (cursor === undefined) return null;
  try {
    return z
      .string()
      .regex(/^[1-9][0-9]{0,17}$/)
      .parse(decodeCursor(cursor)["id"]);
  } catch {
    throw invalidRequest();
  }
}

/** One of the team's own lists, read only when the page speaks of such a thing: its names by id. */
const listed = (type: string, list: string, ar: string, en: string) =>
  `SELECT '${type}' AS type, one->>'id' AS id, one->${ar} AS ar, one->${en} AS en
    FROM jsonb_array_elements(
      CASE WHEN EXISTS (SELECT 1 FROM page WHERE target_type = '${type}') THEN ${list} ELSE '[]' END) one`;
const TITLES = ["'titleAr'", "'titleEn'"] as const;
const NAMES = ["'nameAr'", "'nameEn'"] as const;
// The souvenirs' list is the team's alone: for Questify's support the line stays without the name, also once one is
// deleted and its name stands in the record.
const TEAM_ONLY = `NOT app_is_admin() AND EXISTS (
  SELECT 1 FROM organizer_member WHERE organizer_id = $1 AND staff_user_id = app_staff_user_id())`;
const LISTED = [
  listed("event_map", "map_list($2)", ...NAMES),
  listed("event_session", "session_list($2)", ...TITLES),
  listed("sponsor", "sponsor_list($2)", ...NAMES),
  listed("announcement", "announcement_list($2, false) || announcement_list($2, true)", ...TITLES),
  listed("community_goal", "community_goals($2)", "'title'->'ar'", "'title'->'en'"),
  listed(
    "souvenir",
    `CASE WHEN ${TEAM_ONLY} THEN souvenir_list($2)->'rules' ELSE '[]' END`,
    "'item'->'name'->'ar'",
    "'item'->'name'->'en'",
  ),
].join(" UNION ALL ");

// What has its name in the records, at the latest in the one of its deletion (maps, sessions, sponsors, community goals
// and souvenirs since 0269), and the deletions, which hold it as it was before.
const RECORDED = `'quest','category','reward','quest_item','event_map','event_session','sponsor','community_goal',
  'souvenir'`;
const DELETIONS = `'quest.delete','category.delete','reward.remove','quest_item.remove','map.delete',
  'session.delete','sponsor.delete','community.goal_delete','souvenir.delete'`;

// Resolve each language as of the edit, even for an older points-only diff or a deleted quest.
// The most recent recorded title wins. A seeded quest may lack a creation record, in which
// case its next rename or deletion holds the name it had before that change.
// Only current team members can see colleagues' emails, as on Team. Q-373/374 keep an administrator
// and their grant private, while identifying an actual support edit as such.
// What the record tells apart is told apart here too: a scheduled announcement from a sent one, a new map, pin,
// session or sponsor from an edited one. A pin goes by the name of its map.
const HISTORY = `
  WITH page AS MATERIALIZED (
    SELECT id, at, actor_id, support_grant_id IS NOT NULL AS support,
           CASE WHEN action = 'announcement.send' AND after->>'scheduled' = 'true' THEN 'announcement.schedule'
                WHEN action IN ('map.save','map.pin_save','session.save','sponsor.save')
                     AND after->>'created' = 'true' THEN replace(action, 'save', 'create')
                ELSE action END AS action,
           CASE target_type WHEN 'map_pin' THEN 'event_map' ELSE target_type END AS target_type,
           CASE WHEN thing ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN thing::uuid END AS target,
           before, after
    FROM audit_log CROSS JOIN LATERAL (
      SELECT CASE target_type WHEN 'map_pin' THEN coalesce(after->>'map', before->>'map') ELSE target_id END AS thing
    ) AS about
    WHERE organizer_id = $1 AND event_id = $2 AND actor_type = 'staff'
      AND action = ANY($3::text[]) AND ($4::bigint IS NULL OR id < $4)
    ORDER BY id DESC LIMIT $5
  ), listed AS MATERIALIZED (${LISTED})
  SELECT a.id::text, a.at, a.action,
         CASE WHEN a.support THEN 'support' ELSE 'staff' END AS actor,
         m.email,
         CASE WHEN a.target_type IN ('quest','category','reward','quest_item')
              THEN left(a.target::text,8) END AS reference,
         CASE WHEN a.target_type = 'souvenir' AND NOT (${TEAM_ONLY}) THEN '{"ar": null, "en": null}'::jsonb
              ELSE jsonb_build_object(
           'ar', coalesce(names.title->'ar', a.after->'nameAr', a.before->'nameAr',
                          to_jsonb(q.title_ar), to_jsonb(c.name_ar), to_jsonb(r.name_ar), to_jsonb(i.name_ar), l.ar),
           'en', coalesce(names.title->'en', a.after->'nameEn', a.before->'nameEn',
                          to_jsonb(q.title_en), to_jsonb(c.name_en), to_jsonb(r.name_en), to_jsonb(i.name_en), l.en)
         ) END AS name,
         coalesce((
           SELECT jsonb_agg(jsonb_build_object('field', field, 'before', a.before->field, 'after', a.after->field)
                            ORDER BY ordinal)
           FROM unnest($6::text[]) WITH ORDINALITY AS fields(field, ordinal)
           WHERE a.action IN ('quest.update', 'category.update', 'reward.update', 'event.update','quest_item.update')
             AND a.before ? field AND a.after ? field
             AND jsonb_typeof(a.before->field) IN ('number','string','boolean','null')
             AND jsonb_typeof(a.after->field) IN ('number','string','boolean','null')
         ), '[]'::jsonb) AS changes
  FROM page a
  LEFT JOIN team_members() m ON NOT a.support AND m.staff_user_id = a.actor_id
    AND EXISTS (SELECT 1 FROM organizer_member WHERE organizer_id = $1 AND staff_user_id = app_staff_user_id())
  LEFT JOIN quest q ON a.target_type = 'quest' AND q.event_id = $2 AND q.id = a.target
  LEFT JOIN category c ON a.target_type = 'category' AND c.event_id = $2 AND c.id = a.target
  LEFT JOIN reward r ON a.target_type = 'reward' AND r.event_id = $2 AND r.id = a.target
  LEFT JOIN quest_item i ON a.target_type = 'quest_item' AND i.event_id = $2 AND i.id = a.target
  LEFT JOIN listed l ON l.type = a.target_type AND l.id = a.target::text
  LEFT JOIN LATERAL (
    SELECT jsonb_object_agg(language, label) AS title FROM (
      SELECT DISTINCT ON (language) language, label FROM audit_log h
      CROSS JOIN LATERAL (SELECT CASE
        WHEN h.id > a.id OR h.action IN (${DELETIONS})
        THEN h.before ELSE h.after END AS data) snapshot
      CROSS JOIN LATERAL (VALUES
        ('ar', coalesce(data->'titleAr',data->'nameAr',data->'title'->'ar',data->'name'->'ar')),
        ('en', coalesce(data->'titleEn',data->'nameEn',data->'title'->'en',data->'name'->'en'))
      ) AS words(language,label)
      WHERE a.target_type IN (${RECORDED})
        AND h.organizer_id=$1 AND h.event_id=$2 AND h.target_type=a.target_type
        AND h.target_id=a.target::text AND h.actor_type='staff' AND h.action=ANY($3::text[])
        AND jsonb_typeof(label) IN ('string','null')
      ORDER BY language, (h.id <= a.id) DESC, CASE WHEN h.id <= a.id THEN -h.id ELSE h.id END
    ) AS nearest
  ) names ON true
  ORDER BY a.id DESC`;

/** FR-1029/1030. A read-only view over the same scoped event as the change-set review. */
export function listEventHistory(
  pool: Pool,
  actor: Actor,
  eventId: string,
  cursor: string | undefined,
): Promise<SetDone<EventHistoryPage>> {
  const before = beforeId(cursor);
  return inEvent(pool, actor, eventId, async (client) => {
    const { rows } = await client.query<Omit<EventHistoryEntry, "at"> & { at: Date }>(HISTORY, [
      actor.organizerId,
      eventId,
      ACTIONS,
      before,
      PAGE_SIZE + 1,
      HISTORY_FIELDS,
    ]);
    const entries = rows.slice(0, PAGE_SIZE).map((row) => ({ ...row, at: row.at.toISOString() }));
    const nextCursor = rows.length > PAGE_SIZE ? encodeCursor({ id: entries.at(-1)?.id }) : null;
    return { kind: "done", value: { entries, nextCursor } };
  });
}
