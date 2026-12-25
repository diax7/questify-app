import type { Language } from "@questify/shared";
import { eventCalendar } from "#src/lib/event-calendar.ts";
import type { CardEvent, CardResult } from "#src/lib/event-card.ts";
import { cardFor } from "#src/lib/event-lookup.ts";
import { textIn } from "#src/lib/invitation-landing.ts";
import { isLanguage } from "#src/lib/language.ts";

type Context = Readonly<{ params: Promise<{ lang: string; code: string }> }>;

/** What an answer without an event says: the code is wrong, asked for too often, or the event cannot be read now. */
const REFUSALS: Readonly<Record<Exclude<CardResult["kind"], "found">, number>> = {
  not_found: 404,
  throttled: 429,
  unavailable: 503,
};

const HEADERS = { "cache-control": "no-store" } as const;

function calendarOf(event: CardEvent, language: Language): Response {
  const entry = {
    id: event.id,
    name: textIn(event.name, language),
    venue: textIn(event.venue, language),
    startsAt: event.startsAt,
    endsAt: event.endsAt,
  };
  return new Response(eventCalendar(entry, new Date()), {
    headers: {
      ...HEADERS,
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'attachment; filename="event.ics"',
    },
  });
}

/**
 * The event as a calendar file. The player app opens this address for "Add to calendar", so the phone's own calendar takes
 * it (`calendarLink`); like the invitation, it answers only to somebody who knows the event's code.
 */
export async function GET(_request: Request, { params }: Context): Promise<Response> {
  const { lang, code } = await params;
  if (!isLanguage(lang)) return new Response(null, { status: 404, headers: HEADERS });
  const result = await cardFor(code);
  return result.kind === "found"
    ? calendarOf(result.event, lang)
    : new Response(null, { status: REFUSALS[result.kind], headers: HEADERS });
}
