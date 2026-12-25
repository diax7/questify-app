"use client";

import {
  GAME_LEVEL_KEYS,
  QUEST_DIFFICULTIES,
  QUEST_FACT_LIMITS,
  isLivePoll,
  zoneLabel,
} from "@questify/shared";
import { Fold } from "#src/components/event/Fold.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { PinFields } from "#src/components/quests/PinFields.tsx";
import { QuestNumber, type QuestPart } from "#src/components/quests/quest-part.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { pinTyped } from "#src/lib/coordinates.ts";
import { flashChange, hoursPatch } from "#src/lib/quest-form-rules.ts";
import { hasPlace, type QuestDraft } from "#src/lib/quests.ts";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Checkbox, Field, FieldGroup, Select } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { InfoTip } from "#src/ui/InfoTip.tsx";

/** Whether a quest says anything that is folded away here: then it stands open. */
const isUsed = (draft: QuestDraft): boolean =>
  draft.flash ||
  pinTyped(draft.placeLat, draft.placeLng) ||
  [
    draft.placeNameAr,
    draft.placeNameEn,
    draft.minutes,
    draft.difficulty,
    draft.tipAr,
    draft.tipEn,
    draft.opensAt,
    draft.closesAt,
  ].some((text) => text !== "");

/** What a player reads before they start (ruling R29): where, how long, how hard, and a word of advice. */
function Facts(part: QuestPart) {
  const { place, form, busy } = part;
  const { language } = place;
  const t = useTranslator(language);
  const { placeNameAr, placeNameEn, minutes, difficulty, tipAr, tipEn } = form.draft;
  return (
    <>
      <TwoLanguages
        language={language}
        labels={{ ar: t("quests.field.placeNameAr"), en: t("quests.field.placeNameEn") }}
        texts={{ ar: placeNameAr, en: placeNameEn }}
        limit={QUEST_FACT_LIMITS.placeName}
        disabled={busy}
        change={(lang, text) =>
          form.set(lang === "ar" ? { placeNameAr: text } : { placeNameEn: text })
        }
      />
      <FieldGroup layout="columns">
        <QuestNumber
          part={part}
          field="minutes"
          label={t("quests.field.minutes")}
          value={minutes === "" ? Number.NaN : Number(minutes)}
          change={(value) => form.set({ minutes: Number.isNaN(value) ? "" : String(value) })}
        />
        <Field label={t("quests.field.difficulty")}>
          <Select
            value={difficulty}
            disabled={busy}
            onChange={({ target }) =>
              form.set({ difficulty: target.value as QuestDraft["difficulty"] })
            }
          >
            <option value="">{t("editors.quest.anyLevel")}</option>
            {QUEST_DIFFICULTIES.map((level) => (
              <option key={level} value={level}>
                {t(GAME_LEVEL_KEYS[level])}
              </option>
            ))}
          </Select>
        </Field>
      </FieldGroup>
      <TwoLanguages
        language={language}
        labels={{ ar: t("quests.field.tipAr"), en: t("quests.field.tipEn") }}
        texts={{ ar: tipAr, en: tipEn }}
        limit={QUEST_FACT_LIMITS.tip}
        disabled={busy}
        change={(lang, text) => form.set(lang === "ar" ? { tipAr: text } : { tipEn: text })}
      />
    </>
  );
}

/** From when until when it can be done, in the event's own time. */
function Hours({ place: { language }, form, busy }: QuestPart) {
  const t = useTranslator(language);
  const { draft, checked, zone } = form;
  return (
    <FieldGroup layout="columns">
      {(["opensAt", "closesAt"] as const).map((key) => (
        <Field
          key={key}
          label={t(`quests.field.${key}`)}
          info={
            key === "closesAt" ? undefined : (
              <InfoTip label={t("common.info")}>
                {t("quests.field.windowHint", { zone: zoneLabel(zone, language) })}
              </InfoTip>
            )
          }
          error={form.problem(key, draft[key] === "")}
        >
          <DateTimeInput
            language={language}
            value={draft[key]}
            disabled={busy}
            onBlur={checked.leave(key)}
            onChange={({ target }) => form.set(hoursPatch({ [key]: target.value }, draft))}
          />
        </Field>
      ))}
    </FieldGroup>
  );
}

/** Its hours, and whether players see it only during them. A live poll has its own: sending and closing it. */
function When(part: QuestPart) {
  const { place, form, busy } = part;
  const t = useTranslator(place.language);
  const { draft, before } = form;
  if (isLivePoll(draft.type, draft.config)) {
    return null;
  }
  return (
    <>
      {draft.flashRunning ? null : <Hours {...part} />}
      <Checkbox
        label={t("quests.field.flash")}
        info={infoTip(t, "quests.field.flashHint")}
        checked={draft.flash}
        disabled={busy || draft.flashRunning}
        onChange={({ target }) => form.set(flashChange(target.checked, draft, before))}
      />
    </>
  );
}

/** Where a quest is, how long it takes and when it is open; most start without any of it. */
export function PlaceTime(part: QuestPart) {
  const { place, form } = part;
  const t = useTranslator(place.language);
  const { type } = form.draft;
  return (
    <Fold title={t("editors.quest.placeTime")} open={isUsed(form.before)}>
      <Facts {...part} />
      <When {...part} />
      {hasPlace(type) && type !== "location" ? <PinFields {...part} /> : null}
    </Fold>
  );
}
