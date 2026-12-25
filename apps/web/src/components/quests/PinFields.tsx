"use client";

import type { QuestPart } from "#src/components/quests/quest-part.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { pinTyped } from "#src/lib/coordinates.ts";
import type { QuestDraft } from "#src/lib/quests.ts";
import { Field, FieldGroup, Input } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";

const AXES = [
  { field: "lat", key: "placeLat", word: "quests.place.lat" },
  { field: "lng", key: "placeLng", word: "quests.place.lng" },
] as const;

/** One number of the pin, typed as text: it holds a sign and a point. */
function Coordinate({
  part: { form, busy },
  field,
  name,
  label,
}: Readonly<{
  part: QuestPart;
  field: "lat" | "lng" | "radius";
  name: "placeLat" | "placeLng" | "placeRadius";
  label: string;
}>) {
  const value = form.draft[name];
  return (
    <Field label={label} error={form.problem(field, value.trim() === "")}>
      <Input
        inputMode={field === "radius" ? "numeric" : "decimal"}
        autoComplete="off"
        dir="ltr"
        value={value}
        disabled={busy}
        onBlur={form.checked.leave(field)}
        onChange={({ target }) => form.set({ [name]: target.value } satisfies Partial<QuestDraft>)}
      />
    </Field>
  );
}

/**
 * Where a quest stands on the map (T-303b): a link to the place, or its two numbers, and the circle around it. A check-in
 * happens inside that circle; for a scan it only helps to notice who cannot have been there.
 */
export function PinFields(part: QuestPart) {
  const { place, form, busy } = part;
  const t = useTranslator(place.language);
  const { type, placeLat, placeLng } = form.draft;
  const needed = type === "location";
  return (
    <FieldGroup
      legend={t("quests.place.title")}
      info={infoTip(t, needed ? "quests.place.helpLocation" : "quests.place.help")}
    >
      <Field label={t("studio.details.mapLink")} error={form.problem("mapLink")}>
        <Input
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          dir="ltr"
          placeholder="24.7136, 46.6753"
          value={form.link}
          disabled={busy}
          onBlur={form.checked.leave("mapLink")}
          onChange={({ target }) => form.typeLink(target.value)}
        />
      </Field>
      <FieldGroup layout="columns">
        {AXES.map(({ field, key, word }) => (
          <Coordinate key={field} part={part} field={field} name={key} label={t(word)} />
        ))}
      </FieldGroup>
      {needed || pinTyped(placeLat, placeLng) ? (
        <Coordinate
          part={part}
          field="radius"
          name="placeRadius"
          label={t("editors.quest.radius")}
        />
      ) : null}
    </FieldGroup>
  );
}
