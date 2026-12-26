import type { Language } from "@questify/shared";
import { chipOf, type EventView } from "#src/lib/events.ts";
import { translatorFor } from "#src/lib/language.ts";
import { Badge } from "#src/ui/Feedback.tsx";

/** Where an event stands, in one word: on its card, in a list, and in the menu that changes between events. */
export function EventChip({
  language,
  event,
}: Readonly<{ language: Language; event: Pick<EventView, "statusNow" | "suspension"> }>) {
  const { says, tone } = chipOf(event);
  return <Badge tone={tone}>{translatorFor(language)(says)}</Badge>;
}
