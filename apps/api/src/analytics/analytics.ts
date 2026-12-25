import {
  ANALYTICS_SCHEMAS,
  sponsorRawSchema,
  sponsorTotals,
  type AnalyticsPanel,
  type SponsorTotals,
} from "@questify/shared";
import type { Pool } from "pg";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import type { OrganizerContext } from "#src/organizers/store";
import { teamSeat } from "#src/organizers/store";

export type AnalyticsDeps = Readonly<{ pool: Pool }>;

/** The database door behind each panel (migrations 0102 and 0222); constants, never taken from a request. */
const DOORS: Readonly<Record<AnalyticsPanel, string>> = {
  participation: "analytics_participation",
  quests: "analytics_quests",
  economy: "analytics_economy",
  activity: "analytics_activity",
};

/**
 * One door of the exports and analytics under the member's seat: its answer, or undefined when the database refuses
 * with AN404 (an event, or a sponsor, outside the member's organizer or event limit). Any other fault is thrown.
 */
export async function callDoor(
  deps: AnalyticsDeps,
  team: OrganizerContext,
  sql: string,
  values: readonly unknown[],
): Promise<unknown> {
  try {
    return await withConnection(deps.pool, (client) =>
      withRequestContext(client, teamSeat(team), async () => {
        const { rows } = await client.query(`SELECT ${sql} AS answer`, [...values]);
        return rows[0]?.["answer"];
      }),
    );
  } catch (error) {
    if ((error as { code?: string }).code === "AN404") {
      return undefined;
    }
    throw error;
  }
}

/**
 * One panel of the event's analytics as the team member reads it: the door's answer, checked against the panel's
 * schema so nothing but counts can leave. Undefined for an event outside the member's organizer or event limit (the
 * database raises AN404). Each door reads indexes and the players' own rows, never the points record. An event of
 * 50,000 players answers in well under a second; `activity`, which reads every finish, takes under two for 600,000 of
 * them.
 */
export async function readAnalytics(
  deps: AnalyticsDeps,
  team: OrganizerContext,
  eventId: string,
  panel: AnalyticsPanel,
): Promise<unknown> {
  const answer = await callDoor(deps, team, `${DOORS[panel]}($1)`, [eventId]);
  return answer === undefined ? undefined : ANALYTICS_SCHEMAS[panel].parse(answer);
}

/** How long an event's answer for one panel is shared among its team. */
export const ANALYTICS_CACHE_MS = 30_000;
/** Past this many answers the map is emptied rather than grown (one instance's events in half a minute). */
const MAP_CAP = 500;

export type AnalyticsReader = Readonly<{
  /** As {@link readAnalytics}, from the answer the event's team shares when there is one. */
  read: (team: OrganizerContext, eventId: string, panel: AnalyticsPanel) => Promise<unknown>;
}>;

/**
 * The panels for the event's pages. A panel says the same to everybody who may read it, so one answer per event and
 * panel is kept for {@link ANALYTICS_CACHE_MS} and shared, concurrent readers included. Each request first asks the
 * database whether this member may read the event's figures (`analytics_authorize`, the question every door asks), so
 * nothing kept is ever answered to a caller the database refuses. A read that failed is forgotten at once.
 */
export function createAnalyticsReader(
  deps: AnalyticsDeps,
  now: () => number = Date.now,
): AnalyticsReader {
  const kept = new Map<string, Readonly<{ until: number; answer: Promise<unknown> }>>();
  const readShared = (key: string, load: () => Promise<unknown>): Promise<unknown> => {
    if (kept.size >= MAP_CAP) {
      kept.clear();
    }
    const entry = { until: now() + ANALYTICS_CACHE_MS, answer: load() };
    kept.set(key, entry);
    const forget = () => {
      if (kept.get(key) === entry) {
        kept.delete(key);
      }
    };
    entry.answer.then((answer) => (answer === undefined ? forget() : undefined), forget);
    return entry.answer;
  };

  return {
    read: async (team, eventId, panel) => {
      const accepted = await callDoor(deps, team, "analytics_authorize($1)", [eventId]);
      if (accepted === undefined) {
        return undefined;
      }
      const key = `${eventId}:${panel}`;
      const found = kept.get(key);
      const shared = found !== undefined && found.until > now() ? await found.answer : undefined;
      // Undefined also when the member whose read is shared lost their place meanwhile: that says nothing of this one.
      return shared ?? readShared(key, () => readAnalytics(deps, team, eventId, panel));
    },
  };
}

/**
 * A sponsor's totals as the sponsor may see them (FR-1306, FR-1626): the door's exact counts checked against the strict
 * schema, then every count under the floor left out. Undefined for an event or a sponsor the member cannot reach.
 */
export async function readSponsorTotals(
  deps: AnalyticsDeps,
  team: OrganizerContext,
  eventId: string,
  sponsorId: string,
): Promise<SponsorTotals | undefined> {
  const answer = await callDoor(deps, team, "analytics_sponsor($1, $2)", [eventId, sponsorId]);
  return answer === undefined ? undefined : sponsorTotals(sponsorRawSchema.parse(answer));
}
