import { REF_VALUE } from "#src/push/push";

/**
 * Where a tap on a push or a center row goes (ADR-349 (4), T-501c). The server never sends a link: a payload carries
 * ids only, and the app maps the kind and those ids to its own screens through this fixed table, so a payload can never
 * open an arbitrary address. A kind the table does not know (an older app meeting a newer kind), a promotional kind
 * and every id that does not check out open the center row.
 */

type Target =
  | "center"
  | "event"
  | "quests"
  | "rewards"
  | "ranking"
  | "info"
  | "agenda"
  | "announcements"
  | "home"
  | "requests";

/**
 * The kind of every owed push (the plan's table in `docs/plans/2026-10-28-t-501-push.md`) and where it opens. T-501d to
 * T-501g add their `notice_kind` rows and templates; a test requires every kind with a template to appear here, so a
 * slice that adds a kind adds its route (or `center`) in the same change.
 */
export const NOTIFICATION_TARGETS: ReadonlyMap<string, Target> = new Map<string, Target>([
  ["join_accepted", "event"],
  ["join_declined", "center"],
  ["help_answered", "requests"],
  ["help_answered_questify", "requests"],
  ["help_solved", "requests"],
  ["rank_prize", "rewards"],
  ["submission_approved", "quests"],
  ["submission_rejected", "quests"],
  ["reward_ready", "rewards"],
  ["reward_ending", "rewards"],
  ["flash_quest", "quests"],
  ["boost_start", "quests"],
  ["poll_sent", "event"],
  ["community_step", "event"],
  ["category_open", "quests"],
  ["event_soon", "event"],
  ["streak_reminder", "home"],
  ["shop_closing", "rewards"],
  ["invitation", "center"],
  ["category_hint", "quests"],
  ["announcement", "announcements"],
  ["rank_top_ten", "ranking"],
  ["rank_top_ten_exit", "ranking"],
  ["session_reminder", "agenda"],
  ["session_message", "agenda"],
  ["staff_briefing", "center"],
  ["username_changed", "center"],
  ["data_exported", "center"],
  ["group_push_event", "event"],
  ["group_push_promo", "center"],
]);

const EVENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Whether the text is an event id (a UUID), the only thing a route is ever built from besides a numeric id. */
export const isEventId = (value: unknown): value is string =>
  typeof value === "string" && EVENT_ID.test(value);

export type NotificationRoute =
  | Readonly<{ kind: "route"; href: string }>
  | Readonly<{ kind: "center" }>;

const CENTER: NotificationRoute = { kind: "center" };

/** The one thing on a page a notice can name: the page opens on it. The reference and the page's parameter share a name. */
const NAMED: Readonly<Partial<Record<Target, string>>> = {
  quests: "quest",
  rewards: "redemption",
  agenda: "session",
  requests: "ticket",
};

/** The page, opened on what the notice is about when its id checks out. */
function openedOn(page: string, target: Target, refs: Readonly<Record<string, string>>): string {
  const name = NAMED[target];
  const id = name === undefined ? undefined : refs[name];
  return id !== undefined && REF_VALUE.test(id) ? `${page}?${name}=${id}` : page;
}

/**
 * The app route for a notification, or `center`. `eventId` is the notification's event (null for none), `refs` its
 * reference ids; both are checked here, so only an event UUID and one checked id are ever put in a route.
 */
export function notificationRoute(
  kind: string,
  eventId: string | null,
  refs: Readonly<Record<string, string>>,
): NotificationRoute {
  const target = NOTIFICATION_TARGETS.get(kind);
  if (target === undefined || target === "center") return CENTER;
  if (target === "home") return { kind: "route", href: "/home" };
  if (target === "requests") return { kind: "route", href: openedOn("/requests", target, refs) };
  if (!isEventId(eventId)) return CENTER;
  const event = `/event/${eventId}`;
  const page = target === "event" ? event : `${event}/${target}`;
  return { kind: "route", href: openedOn(page, target, refs) };
}
