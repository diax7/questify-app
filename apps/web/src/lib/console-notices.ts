import {
  asWritten,
  bannerBodySchema,
  eventMaintenanceBodySchema,
  noticesViewSchema,
  toLocalInput,
  type BannerBody,
  type MessageKey,
  type NoticesView,
} from "@questify/shared";
import { NO_MESSAGE, SWITCHES_API, type MessageDraft } from "#src/lib/console-switches.ts";
import { SAUDI_ZONE } from "#src/lib/saudi-time.ts";

/** The console's maintenance mode and banner (T-703b, FR-1771, FR-1772). */
export const NOTICES_API = `${SWITCHES_API}/notices`;
export const GLOBAL_MAINTENANCE_PATH = `${SWITCHES_API}/maintenance/global`;
export const EVENT_MAINTENANCE_PATH = `${SWITCHES_API}/maintenance/events`;
export const BANNER_PATH = `${SWITCHES_API}/banner`;

export const eventResumePath = (eventId: string): string =>
  `${EVENT_MAINTENANCE_PATH}/${encodeURIComponent(eventId)}`;

export type PausedEvent = NoticesView["maintenance"]["events"][number];
export type Banner = NonNullable<NoticesView["banner"]>;

/** Where play stands still: everywhere, or in one event, by the code its players join it with. */
export type PausedPlace = "all" | Readonly<{ joinCode: string; name: string }>;

/** What players read there while play is paused, or null while they play. */
export const messageOf = (
  { maintenance }: NoticesView,
  where: PausedPlace,
): NoticesView["maintenance"]["global"] =>
  where === "all"
    ? maintenance.global
    : (maintenance.events.find(({ joinCode }) => joinCode === where.joinCode)?.message ?? null);

/** Answers undefined when the body is not the expected shape, so a changed API shows the error state. */
export function readNotices(body: unknown): NoticesView | undefined {
  const parsed = noticesViewSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

/** The join code as the API takes it, or undefined for what cannot be one. */
export function joinCodeOf(typed: string): string | undefined {
  const parsed = eventMaintenanceBodySchema.shape.joinCode.safeParse(typed);
  return parsed.success ? parsed.data : undefined;
}

/** A banner as its form holds it: its message, and its times on the clock in Saudi Arabia, as everywhere in the console. */
export type BannerDraft = Readonly<{ message: MessageDraft; startsAt: string; endsAt: string }>;
export type BannerTime = "startsAt" | "endsAt";

export const bannerDraftOf = (banner: Banner | null): BannerDraft =>
  banner === null
    ? { message: NO_MESSAGE, startsAt: "", endsAt: "" }
    : {
        message: asWritten(banner.message),
        startsAt: toLocalInput(new Date(banner.startsAt), SAUDI_ZONE),
        endsAt: toLocalInput(new Date(banner.endsAt), SAUDI_ZONE),
      };

/** The moment a date-time field means in Saudi Arabia, or undefined when it is not a date and a time. */
function instantOf(local: string): string | undefined {
  const time = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)
    ? Date.parse(`${local}+03:00`)
    : Number.NaN;
  return Number.isNaN(time) ? undefined : new Date(time).toISOString();
}

/** What is wrong with the time it shows in: no start, or an end that does not come after it. */
export function bannerFaults(
  draft: BannerDraft,
): Readonly<Partial<Record<BannerTime, MessageKey>>> {
  const startsAt = instantOf(draft.startsAt);
  const endsAt = instantOf(draft.endsAt);
  return {
    ...(startsAt === undefined ? { startsAt: "console.questify.invalid.startsAt" } : {}),
    ...(endsAt === undefined || (startsAt !== undefined && endsAt <= startsAt)
      ? { endsAt: "console.questify.invalid.endsAt" }
      : {}),
  };
}

/** The banner the API takes, once its message and its times are right. */
export function bannerBodyOf(draft: BannerDraft, message: MessageDraft): BannerBody | undefined {
  const parsed = bannerBodySchema.safeParse({
    message,
    startsAt: instantOf(draft.startsAt),
    endsAt: instantOf(draft.endsAt),
  });
  return parsed.success ? parsed.data : undefined;
}

/** Whether players see the banner now, will see it, or saw it. */
export function bannerState({ startsAt, endsAt }: Banner, now: number): "on" | "soon" | "over" {
  if (now < Date.parse(startsAt)) {
    return "soon";
  }
  return now < Date.parse(endsAt) ? "on" : "over";
}
