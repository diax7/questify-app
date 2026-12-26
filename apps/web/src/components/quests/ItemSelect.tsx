"use client";

import { formatNumber, type Language, type MessageKey } from "@questify/shared";
import { eventApi, eventPages } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { questItemsOf, type QuestItem } from "#src/lib/quest-items.ts";
import { textFor } from "#src/lib/quests.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Field, InlineControls, Select } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";

export type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

const NONE: readonly QuestItem[] = [];

/** What the first line says: that there is no gift is only known once the gifts were read. */
const FIRST_LINE = {
  loading: "common.loading",
  failed: "state.failed",
  ready: "questItems.pickerNone",
} as const satisfies Record<string, MessageKey>;

/**
 * The gift that comes with a quest or with finishing a stage (T-304d, FR-522): none, or one of the event's own, each with
 * how many are left. An event without any has the way to the page where they are made.
 */
export function ItemSelect({
  place,
  info,
  value,
  error,
  disabled,
  change,
}: Readonly<{
  place: Place;
  info: MessageKey;
  value: string;
  error?: string | undefined;
  disabled: boolean;
  change: (itemId: string) => void;
}>) {
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const { state } = useEventRead(`${api}/quest-items`, questItemsOf, api);
  const items = state.kind === "ready" ? state.value : NONE;
  const number = (count: number) => formatNumber(count, language);
  const select = (
    <Select
      // Until the gifts are there, the chosen one has no name to show.
      value={items.some(({ id }) => id === value) ? value : ""}
      disabled={disabled || items.length === 0}
      onChange={({ target }) => change(target.value)}
    >
      <option value="">{t(FIRST_LINE[state.kind])}</option>
      {items.map(({ id, name, stockLeft, stockTotal }) => (
        <option key={id} value={id}>
          {`${textFor(name, language)} (${t("questItems.left", {
            left: number(stockLeft),
            total: number(stockTotal),
          })})`}
        </option>
      ))}
    </Select>
  );
  return (
    <Field label={t("questItems.picker")} info={infoTip(t, info)} error={error}>
      {state.kind === "ready" && items.length === 0 ? (
        <InlineControls>
          {select}
          <ButtonLink href={`${eventPages(place)}/prizes`}>{t("questItems.open")}</ButtonLink>
        </InlineControls>
      ) : (
        select
      )}
    </Field>
  );
}
