"use client";

import type { Language } from "@questify/shared";
import { EventCover } from "#src/components/event/EventCover.tsx";
import { nameFor, STATUS_TONE, type EventView } from "#src/lib/events.ts";
import { findsText } from "#src/lib/find-text.ts";
import { translatorFor } from "#src/lib/language.ts";
import { daysText } from "#src/lib/spans.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, useListFilter } from "#src/ui/ListToolbar.tsx";

/** Which event to copy (FR-1016): a press on one goes on to its name and its times. */
export function CopyStep({
  language,
  organizerId,
  events,
}: Readonly<{ language: Language; organizerId: string; events: readonly EventView[] }>) {
  const t = translatorFor(language);
  const list = useListFilter();
  const shown = events.filter(({ name, joinCode }) =>
    findsText(list.query, [name.ar, name.en, joinCode]),
  );
  return (
    <>
      <ListToolbar language={language} list={list} total={events.length} />
      {shown.length === 0 ? (
        <NoMatch language={language} list={list} />
      ) : (
        <List label={t("studio.new.copy")}>
          {shown.map((event) => (
            <ListRow
              key={event.id}
              language={language}
              picture={
                <EventCover
                  organizerId={organizerId}
                  eventId={event.id}
                  name={event.name}
                  banner={event.branding?.banner}
                  lazy
                />
              }
              title={nameFor(event, language)}
              href={`/${language}/organizers/${organizerId}/events/new?step=basics&copy=${event.id}`}
              state={
                <Badge tone={STATUS_TONE[event.statusNow]}>
                  {t(`events.status.${event.statusNow}`)}
                </Badge>
              }
              facts={[daysText(event, language)]}
            />
          ))}
        </List>
      )}
    </>
  );
}
