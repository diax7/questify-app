"use client";

import {
  MAP_AMENITIES,
  MAP_LIMITS,
  MAP_PIN_KINDS,
  amenityKey,
  type TeamMap,
  type TeamMapPin,
} from "@questify/shared";
import { Segments } from "#src/components/event/Choices.tsx";
import { PinPlace } from "#src/components/maps/PinPlace.tsx";
import type { EventMaps } from "#src/components/maps/use-event-maps.ts";
import type { PinForm } from "#src/components/maps/use-pin-form.ts";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { pinnedQuestIds } from "#src/lib/maps.ts";
import { pinNameless } from "#src/lib/pin-form.ts";
import { Field, Select } from "#src/ui/Field.tsx";

type Props = Readonly<{
  here: EventMaps;
  map: TeamMap;
  /** Null for a new one. */
  pin: TeamMapPin | null;
  form: PinForm;
  busy: boolean;
}>;

/** Which quest is here: one that has no pin anywhere yet, or the one this pin has. */
function QuestField({ here: { naming, quests, maps }, pin, form, busy }: Props) {
  const { t, quests: titles } = naming;
  const { typed, set, problem, checked } = form;
  const pinned = pinnedQuestIds(maps);
  const own = pin === null ? null : pin.questId;
  return (
    <Field label={t("maps.pin.quest")} error={problem("quest", typed.questId === "")}>
      <Select
        value={typed.questId}
        disabled={busy}
        onBlur={checked.leave("quest")}
        onChange={({ target }) => set({ questId: target.value })}
      >
        <option value="">{t("maps.pin.questNone")}</option>
        {quests
          .filter(({ id }) => id === own || !pinned.has(id))
          .map(({ id }) => (
            <option key={id} value={id}>
              {titles.get(id)}
            </option>
          ))}
      </Select>
    </Field>
  );
}

/** What a place is called and what a player reads about it. A quest has both by itself. */
function PlaceTexts({ here: { naming }, form, busy }: Props) {
  const { language, t } = naming;
  const { typed, set, problem, checked } = form;
  return (
    <>
      <TwoLanguages
        language={language}
        labels={{ ar: t("maps.pin.nameAr"), en: t("maps.pin.nameEn") }}
        texts={{ ar: typed.nameAr, en: typed.nameEn }}
        error={problem("name", pinNameless(typed))}
        limit={MAP_LIMITS.name}
        disabled={busy}
        change={(lang, text) => set(lang === "ar" ? { nameAr: text } : { nameEn: text })}
        leave={checked.leave("name")}
      />
      <TwoLanguages
        language={language}
        labels={{ ar: t("maps.pin.detailsAr"), en: t("maps.pin.detailsEn") }}
        texts={{ ar: typed.detailsAr, en: typed.detailsEn }}
        error={problem("details")}
        limit={MAP_LIMITS.details}
        rows={3}
        disabled={busy}
        change={(lang, text) => set(lang === "ar" ? { detailsAr: text } : { detailsEn: text })}
      />
    </>
  );
}

/** What a pin says it is, what it is called, and where it stands. */
export function PinFields(props: Props) {
  const { here, map, pin, form, busy } = props;
  const { t } = here.naming;
  const { typed, set, problem } = form;
  return (
    <>
      <Segments
        legend={t("maps.pin.kind")}
        options={MAP_PIN_KINDS.map((kind) => ({ value: kind, label: t(`maps.pin.kind.${kind}`) }))}
        value={typed.kind}
        error={problem("kind")}
        disabled={busy}
        change={(kind) => set({ kind })}
      />
      {typed.kind === "amenity" ? (
        <Segments
          legend={t("maps.pin.amenity")}
          options={MAP_AMENITIES.map((one) => ({ value: one, label: t(amenityKey(one)) }))}
          value={typed.amenity}
          error={problem("amenity")}
          disabled={busy}
          change={(amenity) => set({ amenity })}
        />
      ) : null}
      {typed.kind === "quest" ? <QuestField {...props} /> : <PlaceTexts {...props} />}
      <PinPlace
        naming={here.naming}
        map={map}
        id={pin && pin.id}
        typed={typed}
        sponsors={here.sponsors}
        busy={busy}
        put={set}
      />
    </>
  );
}
