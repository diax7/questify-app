import type { Language } from "@questify/shared";
import type { EventStatus } from "#src/lib/events.ts";
import { isRecord } from "#src/lib/is-record.ts";
import {
  hasOfficialRules,
  type Prize,
  type PrizeSettings,
  type ResultsState,
} from "#src/lib/prizes.ts";
import type { QuestItem } from "#src/lib/quest-items.ts";

/** What can still change on the page of the winners. */
export type MayChange = Readonly<{
  /** Prizes come and go, their places change, and the ranking gives prizes or none. */
  places: boolean;
  /** What a prize is called. */
  names: boolean;
  /** A quest can still get something to give at the desk. */
  items: boolean;
  /** How many of those things there are and what they are called, and the organizer's own rules. */
  rest: boolean;
}>;

/**
 * Everything until the event starts; from then on who wins what is settled (FR-519), and with the owner's confirmation the
 * prizes' names too (FR-1719). In an archived event nothing changes. The server refuses the rest.
 */
export function mayChange(
  status: EventStatus | undefined,
  results: ResultsState | null,
): MayChange {
  const places = status === "draft" || status === "scheduled";
  const rest = status !== "archived";
  return {
    places,
    names: places || (rest && (results === "not_ended" || results === "open")),
    items: rest && status !== "ended",
    rest,
  };
}

/** The drawers that are not about one prize or one item, by their name in the address. */
export const NEW_ITEM = "new-item";
export const RULES = "rules";
export const REVEAL = "reveal";
/** Who still has a prize to collect. */
export const DESK = "desk";

export type WinnersDrawer =
  /** Null for a new one. */
  | Readonly<{ kind: "prize"; prize: Prize | null }>
  | Readonly<{ kind: "item"; item: QuestItem | null }>
  | Readonly<{ kind: "rules" | "reveal" | "desk" }>;

type MayOpen = MayChange & Readonly<{ reveal: boolean; desk: boolean }>;

/** The drawer with a name of its own in the address, while it may open. */
const namedDrawer = (editing: string | null, may: MayOpen): WinnersDrawer | null =>
  new Map<string | null, WinnersDrawer>([
    ...(may.items ? [[NEW_ITEM, { kind: "item", item: null }] as const] : []),
    ...(may.rest ? [[RULES, { kind: "rules" }] as const] : []),
    ...(may.reveal ? [[REVEAL, { kind: "reveal" }] as const] : []),
    ...(may.desk ? [[DESK, { kind: "desk" }] as const] : []),
  ]).get(editing) ?? null;

/**
 * What the page's address opens: null when it names nothing that is there, or something that cannot change any more.
 * `prize` and `item` are the ones with the id in the address.
 */
export function drawerOf(
  { editing, adding }: Readonly<{ editing: string | null; adding: boolean }>,
  { prize, item }: Readonly<{ prize: Prize | null; item: QuestItem | null }>,
  may: MayOpen,
): WinnersDrawer | null {
  if (adding && may.places) {
    return { kind: "prize", prize: null };
  }
  if (prize !== null && may.names) {
    return { kind: "prize", prize };
  }
  if (item !== null && may.rest) {
    return { kind: "item", item };
  }
  return namedDrawer(editing, may);
}

/** The event's code, which its public pages have in their address. */
export function eventCodeOf(body: unknown): string | undefined {
  const event = isRecord(body) && isRecord(body["event"]) ? body["event"] : {};
  const code = event["joinCode"];
  return typeof code === "string" ? code : undefined;
}

/** The page with the official rules everybody can read, or null while there is nothing on it. */
export const rulesPage = (
  settings: PrizeSettings,
  code: string | undefined,
  language: Language,
): string | null =>
  code !== undefined && hasOfficialRules(settings) ? `/${language}/e/${code}/rules` : null;
