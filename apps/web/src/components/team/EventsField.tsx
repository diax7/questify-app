"use client";

import type { Language } from "@questify/shared";
import { Chips, Segments } from "#src/components/event/Choices.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { EventView } from "#src/lib/events.ts";
import { eventChoices, SCOPE_MOST, type EventScope } from "#src/lib/team.ts";
import { visibleScope } from "#src/lib/visible-scope.ts";

/**
 * The events an editor may open (FR-1724): every one, also those still to come, or chosen ones. Before there is an event
 * there is nothing to choose, so it is not asked.
 */
export function EventsField({
  language,
  events,
  value,
  wrong,
  disabled,
  change,
}: Readonly<{
  language: Language;
  events: readonly EventView[];
  value: EventScope;
  /** Only some were asked for, and none is chosen. */
  wrong: boolean;
  disabled: boolean;
  change: (scope: EventScope) => void;
}>) {
  const t = useTranslator(language);
  if (events.length === 0 && value === null) {
    return null;
  }
  const chosen = visibleScope(value ?? [], events);
  return (
    <>
      <Segments
        legend={t("staff.scope")}
        options={[
          { value: "all", label: t("staff.allEvents") },
          { value: "some", label: t("staff.chosenEvents") },
        ]}
        value={value === null ? "all" : "some"}
        disabled={disabled}
        change={(which) => change(which === "all" ? null : [])}
      />
      {value === null ? null : (
        <Chips
          legend={t("staff.chosenEvents")}
          options={eventChoices(events, language)}
          chosen={chosen}
          most={SCOPE_MOST}
          error={wrong ? t("staff.scopeChoose") : undefined}
          disabled={disabled}
          change={(id, on) => change(on ? [...chosen, id] : chosen.filter((one) => one !== id))}
        />
      )}
    </>
  );
}
