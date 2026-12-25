import type { MessageKey } from "@questify/shared";
import { timesChanged, type EventDraft, type EventView } from "#src/lib/events.ts";

const REFUSABLE = [
  "name",
  "startsAt",
  "endsAt",
  "timezone",
  "cityId",
  "interests",
  "joinMethods",
] as const;
export type Refusable = (typeof REFUSABLE)[number];

/** The API's own refusal of a field, for under that field; undefined when the form has no field for it. */
export function refusedField(
  body: unknown,
  has: readonly Refusable[] = REFUSABLE,
): Readonly<Partial<Record<Refusable, MessageKey>>> | undefined {
  const field = (body as { details?: { field?: unknown } } | undefined)?.details?.field;
  const known = has.find((name) => name === field);
  return known === undefined ? undefined : { [known]: `events.invalid.${known}` };
}

export type SaveQuestion = "access" | "dates";

/** What a save of an existing event must confirm first: a changed access type, else changed times or zone. */
export function saveQuestion(draft: EventDraft, event: EventView): SaveQuestion | null {
  if (draft.access !== event.access) {
    return "access";
  }
  return timesChanged(draft, event) ? "dates" : null;
}

/** Whether the access question's answer leads to the times question: the access change also moves the times. */
export const asksDatesNext = (
  asking: SaveQuestion | null,
  draft: EventDraft | null,
  event: EventView | null,
): boolean => draft !== null && event !== null && asking === "access" && timesChanged(draft, event);
