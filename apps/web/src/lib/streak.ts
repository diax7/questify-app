import {
  STREAK_BONUS_MAX,
  invalidStreakSchema,
  streakConflictSchema,
  streakSettingsBodySchema,
  streakSettingsSchema,
  type MessageKey,
  type StreakField,
  type StreakSettings,
  type StreakSettingsBody,
} from "@questify/shared";

/** The seven ISO weekdays (1 is Monday) in the Saudi week, which starts on Sunday, with the words that name them. */
export const WEEKDAYS = [
  { day: 7, label: "events.streak.sunday" },
  { day: 1, label: "events.streak.monday" },
  { day: 2, label: "events.streak.tuesday" },
  { day: 3, label: "events.streak.wednesday" },
  { day: 4, label: "events.streak.thursday" },
  { day: 5, label: "events.streak.friday" },
  { day: 6, label: "events.streak.saturday" },
] as const satisfies ReadonlyArray<Readonly<{ day: number; label: MessageKey }>>;

/** The most weekdays an event can be closed on: one is left to play. */
export const MOST_CLOSED_WEEKDAYS = 6;

/** What the form holds: the bonus as typed, so an empty box means "no bonus". */
export type StreakDraft = Readonly<{
  bonus: string;
  closedWeekdays: readonly number[];
  closedDays: readonly string[];
}>;

/** The settings in a `GET` or `PUT` answer (`{streak}`), or undefined when it is not that shape. */
export function settingsOf(body: unknown): StreakSettings | undefined {
  const streak =
    typeof body === "object" && body !== null ? (body as { streak?: unknown }).streak : undefined;
  const parsed = streakSettingsSchema.safeParse(streak);
  return parsed.success ? parsed.data : undefined;
}

export const draftOf = (settings: StreakSettings): StreakDraft => ({
  bonus: settings.bonusPoints === null ? "" : String(settings.bonusPoints),
  closedWeekdays: settings.closedWeekdays,
  closedDays: settings.closedDays,
});

/** The streak turned on or off, with everything else as it is saved: the API takes the settings as a whole. */
export const switched = (settings: StreakSettings, enabled: boolean): StreakSettingsBody => ({
  enabled,
  bonusPoints: settings.bonusPoints,
  closedWeekdays: settings.closedWeekdays,
  closedDays: settings.closedDays,
});

export type BodyCheck =
  | Readonly<{ ok: true; body: StreakSettingsBody }>
  | Readonly<{ ok: false; field: StreakField }>;

/** The bonus as a whole number, or null for an empty box; undefined for anything else or out of range. */
function bonusOf(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") {
    return null;
  }
  const value = /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  return Number.isInteger(value) && value >= 1 && value <= STREAK_BONUS_MAX ? value : undefined;
}

/** The request body for a draft, the streak on or off as it is, or the field to fix; checked with the API's own schema. */
export function bodyOf(draft: StreakDraft, enabled: boolean): BodyCheck {
  const bonusPoints = bonusOf(draft.bonus);
  if (bonusPoints === undefined) {
    return { ok: false, field: "bonusPoints" };
  }
  const parsed = streakSettingsBodySchema.safeParse({
    enabled,
    bonusPoints,
    closedWeekdays: draft.closedWeekdays.toSorted((a, b) => a - b),
    closedDays: draft.closedDays,
  });
  return parsed.success
    ? { ok: true, body: parsed.data }
    : {
        ok: false,
        field:
          parsed.error.issues[0]?.path[0] === "closedWeekdays" ? "closedWeekdays" : "closedDays",
      };
}

/** Whether the form holds something the saved settings do not. */
export const differs = (draft: StreakDraft, settings: StreakSettings): boolean =>
  JSON.stringify(draft) !== JSON.stringify(draftOf(settings));

export function toggleWeekday(draft: StreakDraft, day: number): StreakDraft {
  const closed = draft.closedWeekdays.includes(day)
    ? draft.closedWeekdays.filter((item) => item !== day)
    : [...draft.closedWeekdays, day].toSorted((a, b) => a - b);
  return { ...draft, closedWeekdays: closed };
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The day after an ISO date, as an ISO date (the date picker's first choosable day). */
export function dayAfter(day: string): string {
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/**
 * Adds a closed date: only an upcoming day (after the event's today, since days that have started can't change) that
 * is not in the list yet. Undefined when it may not be added.
 */
export function addClosedDay(
  draft: StreakDraft,
  day: string,
  today: string,
): StreakDraft | undefined {
  if (!ISO_DAY.test(day) || day <= today || draft.closedDays.includes(day)) {
    return undefined;
  }
  return { ...draft, closedDays: [...draft.closedDays, day].toSorted() };
}

export const removeClosedDay = (draft: StreakDraft, day: string): StreakDraft => ({
  ...draft,
  closedDays: draft.closedDays.filter((item) => item !== day),
});

/** A closed date that has started: listed, but fixed. */
export const hasStarted = (day: string, today: string): boolean => day <= today;

/** What is wrong with a field: what to do about it, and the day those words name when they name one. */
export type StreakProblem = Readonly<{ key: MessageKey; day?: string }>;
export type StreakProblems = Readonly<
  Partial<Record<"bonusPoints" | "closedWeekdays" | "closedDays", StreakProblem>>
>;

/** What a field that is wrong says. */
export const problemIn = (field: StreakField): StreakProblems =>
  field === "enabled" ? {} : { [field]: { key: `events.streak.invalid.${field}` } };

/** A value out of range, under its field. */
function invalidIn(details: unknown): StreakProblems | undefined {
  const { data } = invalidStreakSchema.safeParse(details);
  return data === undefined || data.field === "enabled" ? undefined : problemIn(data.field);
}

/** A day that has begun since the page was opened, named under the dates. */
function startedIn(details: unknown): StreakProblems | undefined {
  const day = streakConflictSchema.safeParse(details).data?.day;
  return day === undefined
    ? undefined
    : { closedDays: { key: "events.streak.refuse.dayStarted", day } };
}

/** What a refusal says about a field of the form; undefined for every other answer, which the page says as a whole. */
export function refusedIn(body: unknown): StreakProblems | undefined {
  const { code, details } = (body ?? {}) as { code?: unknown; details?: unknown };
  switch (code) {
    case "invalid_streak":
      return invalidIn(details);
    case "streak_conflict":
      return startedIn(details);
    default:
      return undefined;
  }
}
