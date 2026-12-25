import {
  ONE_LANGUAGE_MAX,
  ONE_LANGUAGE_PLACES,
  asWritten,
  hasOneLanguage,
  wordsInOneLanguage,
  type OneLanguage,
  type OneLanguagePlace,
} from "@questify/shared";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import { teamSeat, type OrganizerContext } from "#src/organizers/store";
import type { ReadinessDeps } from "#src/readiness/readiness";

/** A text's two columns as one pair. */
const pair = (name: string): string => `jsonb_build_object('ar', ${name}_ar, 'en', ${name}_en)`;
const pairs = (...names: readonly string[]): string =>
  `jsonb_build_array(${names.map(pair).join(", ")})`;
/** The same for a row of one of the lists the database answers as JSON. */
const itemPair = (name: string): string =>
  `jsonb_build_object('ar', item -> '${name}Ar', 'en', item -> '${name}En')`;

/**
 * Every thing of the event that has words for players, each with its own name and all its texts. What was taken off its
 * list is left out, and so is a souvenir that is given out: its name can no longer be changed. The lists of goals,
 * sessions, maps, sponsors and souvenirs come through their own doors, which refuse an event outside the member's
 * organizer or limit (AN404).
 */
const THINGS = `
  SELECT 'details' AS place, NULL::uuid AS id, NULL::jsonb AS name, ${pairs("name", "venue")} AS texts, 0::bigint AS nr
    FROM event WHERE id = $1
  UNION ALL SELECT 'shop', NULL, NULL, ${pairs("shop_rules")}, 0 FROM event WHERE id = $1
  UNION ALL SELECT 'desk', NULL, NULL, ${pairs("desk_location")}, 0 FROM event WHERE id = $1
  UNION ALL SELECT 'rules', NULL, NULL, ${pairs("rules")}, 0 FROM event WHERE id = $1
  UNION ALL SELECT 'layout', NULL, NULL, config -> 'layout', 0 FROM event WHERE id = $1
  UNION ALL SELECT 'words', NULL, NULL,
                   jsonb_build_object('terms', config -> 'terms', 'texts', config -> 'texts'), 0
    FROM event WHERE id = $1
  UNION ALL SELECT 'quest', q.id, ${pair("q.title")},
                   jsonb_build_array(${pair("q.title")}, ${pair("q.description")}, ${pair("q.place")},
                                     ${pair("q.tip")}, q.type_config,
                                     (SELECT jsonb_agg(${pair("p.name")}) FROM passport_step p
                                      WHERE p.quest_id = q.id)),
                   row_number() OVER (ORDER BY q.position, q.id)
    FROM quest q WHERE q.event_id = $1 AND q.deleted_at IS NULL
  UNION ALL SELECT 'stage', id, ${pair("name")}, ${pairs("name")}, row_number() OVER (ORDER BY position, id)
    FROM category WHERE event_id = $1
  UNION ALL SELECT 'question', id, ${pair("label")}, jsonb_build_array(${pair("label")}, options), position
    FROM event_join_field WHERE event_id = $1 AND kind = 'custom'
  UNION ALL SELECT 'reward', id, ${pair("name")}, ${pairs("name", "description")},
                   row_number() OVER (ORDER BY position, id)
    FROM reward WHERE event_id = $1 AND status = 'active'
  UNION ALL SELECT 'souvenir', (item ->> 'id')::uuid, item #> '{item,name}', item #> '{item,name}', nr
    FROM jsonb_path_query(souvenir_list($1), '$.rules[*] ? (@.status == "draft")')
         WITH ORDINALITY AS souvenirs (item, nr)
  UNION ALL SELECT 'prize', id, ${pair("name")}, ${pairs("name", "description")}, rank_from
    FROM rank_prize WHERE event_id = $1 AND status = 'active'
  UNION ALL SELECT 'questItem', id, ${pair("name")}, ${pairs("name", "description")},
                   row_number() OVER (ORDER BY created_at, id)
    FROM quest_item WHERE event_id = $1 AND status = 'active'
  UNION ALL SELECT 'goal', (item ->> 'id')::uuid, item -> 'title',
                   jsonb_build_array(item -> 'title', jsonb_path_query_array(item, '$.steps[*].moment')), nr
    FROM jsonb_array_elements(community_goals($1)) WITH ORDINALITY AS goals (item, nr)
  UNION ALL SELECT 'session', (item ->> 'id')::uuid, ${itemPair("title")},
                   jsonb_build_array(${itemPair("title")}, ${itemPair("description")}, ${itemPair("place")}), nr
    FROM jsonb_array_elements(session_list($1)) WITH ORDINALITY AS sessions (item, nr)
  UNION ALL SELECT 'sponsor', (item ->> 'id')::uuid, ${itemPair("name")}, ${itemPair("name")}, nr
    FROM jsonb_array_elements(sponsor_list($1)) WITH ORDINALITY AS sponsors (item, nr)
  UNION ALL SELECT 'map', (item ->> 'id')::uuid, ${itemPair("name")}, ${itemPair("name")}, nr
    FROM jsonb_array_elements(map_list($1)) WITH ORDINALITY AS maps (item, nr)
  UNION ALL SELECT 'pin', (item ->> 'id')::uuid, ${itemPair("name")},
                   jsonb_build_array(${itemPair("name")}, ${itemPair("details")}), nr
    FROM jsonb_path_query(map_list($1), '$[*].pins[*]') WITH ORDINALITY AS pins (item, nr)`;

type Thing = Readonly<{
  place: OneLanguagePlace;
  id: string | null;
  name: Readonly<{ ar: string | null; en: string | null }> | null;
  texts: unknown;
}>;

/** The event's words and a souvenir's name are kept with words in both languages always, so theirs are read as written. */
const isOne = ({ place, name, texts }: Thing): boolean =>
  place === "words"
    ? wordsInOneLanguage(texts as Readonly<{ terms: unknown; texts: unknown }>)
    : hasOneLanguage(place === "souvenir" && name !== null ? asWritten(name) : texts);

/**
 * The things of one event whose words for players stand in one language only (ADR-898), in the order of the dashboard's
 * pages. Undefined for an event outside the member's organizer or event limit. Read-only, and nothing is kept.
 */
export async function readOneLanguage(
  deps: ReadinessDeps,
  team: OrganizerContext,
  eventId: string,
): Promise<OneLanguage | undefined> {
  try {
    const things = await withConnection(deps.pool, (client) =>
      withRequestContext(client, teamSeat(team), async () => {
        const { rows } = await client.query<Thing>(
          `SELECT place, id, name, texts FROM (${THINGS}) AS things
           ORDER BY array_position($2::text[], place), nr`,
          [eventId, ONE_LANGUAGE_PLACES],
        );
        return rows;
      }),
    );
    const found = things.filter(isOne);
    return {
      total: found.length,
      things: found.slice(0, ONE_LANGUAGE_MAX).map(({ place, id, name }) => ({ place, id, name })),
    };
  } catch (error) {
    if ((error as { code?: string }).code === "AN404") {
      return undefined;
    }
    throw error;
  }
}
