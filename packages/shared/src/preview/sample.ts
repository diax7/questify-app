import type { PreviewEvent, PreviewText } from "#src/preview/team";

/**
 * The moment the phone in the preview stands at. The dates on it stay the organizer's own: only when a countdown would run
 * to a moment that has passed (the first visit of an event that is over) do they all move ahead together, by whole weeks, so
 * a weekday and a time of day never change.
 */

/** What "Show" offers above the phone, in the order a player lives it. */
export const PREVIEW_STANDINGS = ["before", "first", "halfway", "done", "after"] as const;
export type PreviewStanding = (typeof PREVIEW_STANDINGS)[number];

export type Sample = Readonly<{
  standing: PreviewStanding;
  statusNow: "scheduled" | "live" | "ended";
  /** The moment it is on the phone, in milliseconds. */
  now: number;
  /** An instant of the event as the phone shows it. */
  at: (instant: string) => string;
  /** The part of the event's quests this player has done, from 0 to 1. */
  done: number;
}>;

const WEEK = 7 * 86_400_000;

/** How much of the event's quests is behind a player at each standing. */
const DONE: Readonly<Record<PreviewStanding, number>> = {
  before: 0,
  first: 0,
  halfway: 0.5,
  done: 1,
  after: 0.9,
};

const statusOf = (standing: PreviewStanding): Sample["statusNow"] => {
  if (standing === "before") return "scheduled";
  return standing === "after" ? "ended" : "live";
};

/** The weeks, in milliseconds, that bring `target` past `now`: none while it is still ahead. */
const weeksUntil = (target: number, now: number): number =>
  target > now ? 0 : (Math.floor((now - target) / WEEK) + 1) * WEEK;

/** Inside the event, today's own time counts; outside it, its first moment or the middle of it. */
function during(standing: PreviewStanding, from: number, to: number, now: number): number {
  if (now >= from && now < to) return now;
  return standing === "first" ? from : (from + to) / 2;
}

export function sampleOf(
  event: Pick<PreviewEvent, "startsAt" | "endsAt">,
  standing: PreviewStanding,
  now: Date,
): Sample {
  const [starts, ends, real] = [
    Date.parse(event.startsAt),
    Date.parse(event.endsAt),
    now.getTime(),
  ];
  const statusNow = statusOf(standing);
  const moved =
    statusNow === "ended" ? 0 : weeksUntil(statusNow === "scheduled" ? starts : ends, real);
  const [from, to] = [starts + moved, ends + moved];
  const moments = {
    scheduled: Math.min(real, from - 1),
    live: during(standing, from, to, real),
    ended: to,
  };
  return {
    standing,
    statusNow,
    now: moments[statusNow],
    at: (instant) => new Date(Date.parse(instant) + moved).toISOString(),
    done: DONE[standing],
  };
}

/** The time on the phone, as the server names its own: the app counts with that and not with the browser's clock. */
export const momentOf = ({ now }: Sample): string => new Date(now).toISOString();

/** An instant that may be missing, as the phone shows it. */
export const sampleTime = (sample: Sample, instant: string | null): string | null =>
  instant === null ? null : sample.at(instant);

/** Organizer text by its two languages, and nothing else that came with it. */
export const textOf = (text: PreviewText): PreviewText => ({ ar: text.ar, en: text.en });

/** A name in both languages, as some answers give every name: one that is written in one of them stands for the other too. */
export const bothOf = ({ ar, en }: PreviewText) => ({ ar: ar ?? en ?? "", en: en ?? ar ?? "" });

/** Text that is given in at least one language, or null. */
export const textOrNull = (text: PreviewText): PreviewText | null =>
  (text.ar ?? "") === "" && (text.en ?? "") === "" ? null : textOf(text);
