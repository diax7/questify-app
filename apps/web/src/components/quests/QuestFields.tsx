"use client";

import { QUEST_TYPE_SWITCHES, termFor } from "@questify/shared";
import { useEffect, useRef, type RefObject } from "react";
import { eventPages } from "#src/components/organizer/EventScope.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import styles from "#src/components/quests/form.module.css";
import { KIND_FIELDS } from "#src/components/quests/KindFields.tsx";
import { KindHead } from "#src/components/quests/KindPicker.tsx";
import { MoreOptions } from "#src/components/quests/MoreOptions.tsx";
import { PlaceTime } from "#src/components/quests/PlaceTime.tsx";
import { QuestNumber, type QuestPart } from "#src/components/quests/quest-part.tsx";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import { textFor } from "#src/lib/quests.ts";
import { Notice } from "#src/ui/Feedback.tsx";
import { Field, FieldGroup, Select } from "#src/ui/Field.tsx";
import { TextLink } from "#src/ui/Text.tsx";

const TITLE_LIMIT = 120;
const DESCRIPTION_LIMIT = 2000;

/** What players read first: its name, and what there is to do. */
function Words({ place: { language }, form, busy }: QuestPart) {
  const t = useTranslator(language);
  const { titleAr, titleEn, descriptionAr, descriptionEn } = form.draft;
  return (
    <>
      <TwoLanguages
        language={language}
        labels={{ ar: t("quests.field.titleAr"), en: t("quests.field.titleEn") }}
        texts={{ ar: titleAr, en: titleEn }}
        error={form.problem("title", titleAr === "" && titleEn === "")}
        limit={TITLE_LIMIT}
        disabled={busy}
        leave={form.checked.leave("title")}
        change={(lang, text) => form.set(lang === "ar" ? { titleAr: text } : { titleEn: text })}
      />
      <TwoLanguages
        language={language}
        labels={{ ar: t("quests.field.descriptionAr"), en: t("quests.field.descriptionEn") }}
        texts={{ ar: descriptionAr, en: descriptionEn }}
        limit={DESCRIPTION_LIMIT}
        rows={3}
        disabled={busy}
        change={(lang, text) =>
          form.set(lang === "ar" ? { descriptionAr: text } : { descriptionEn: text })
        }
      />
    </>
  );
}

/** What it pays, and the stage it stands in when there are several, or when the only one does not take it. */
function Worth(part: QuestPart) {
  const {
    place: { language },
    form,
    busy,
    around: { stages },
  } = part;
  const t = useTranslator(language);
  const { currency } = useEventTerms();
  const { type, points, categoryId } = form.draft;
  const refused = form.problem("categoryId");
  return (
    <FieldGroup layout="columns">
      <QuestNumber
        part={part}
        field="points"
        label={t(type === "quiz" ? "editors.quest.perRight" : "quests.field.points", {
          currency: termFor(currency, language),
        })}
        value={points}
        change={(next) => form.set({ points: next })}
      />
      {stages.length < 2 && refused === undefined ? null : (
        <Field label={t("quests.field.category")} error={refused}>
          <Select
            value={categoryId}
            disabled={busy}
            onChange={({ target }) => form.set({ categoryId: target.value })}
          >
            {stages.map(({ id, name }) => (
              <option key={id} value={id}>
                {textFor(name, language)}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </FieldGroup>
  );
}

/** Players do not see this kind while it is switched off for the event; the switch is on the page of features. */
function KindOff({ place, form: { draft }, around: { featureOn } }: QuestPart) {
  const t = useTranslator(place.language);
  const feature = QUEST_TYPE_SWITCHES[draft.type];
  return feature === undefined || featureOn(feature) ? null : (
    <Notice tone="warning">
      {t("editors.lacks.off")}{" "}
      <TextLink href={`${eventPages(place)}/features`}>{t("studio.menu.features")}</TextLink>
    </Notice>
  );
}

/** Finds the box for the quest's name, for the drawer to start with. */
function useNameBox(name: RefObject<HTMLElement | null>) {
  const words = useRef<HTMLDivElement>(null);
  useEffect(() => {
    name.current = words.current?.querySelector<HTMLElement>("input[lang]") ?? null;
  }, [name]);
  return words;
}

/**
 * Everything about one quest, in the order a person thinks: its kind, its name, what to do, what this kind asks for, what
 * it pays; then, folded away, where and when, and the rest (OD-30).
 */
export function QuestFields({
  isNew,
  name,
  ...part
}: QuestPart & Readonly<{ isNew: boolean; name: RefObject<HTMLElement | null> }>) {
  const {
    place: { language },
    form,
    busy,
  } = part;
  const { type } = form.draft;
  const Kind = KIND_FIELDS[type];
  return (
    <>
      <KindHead
        language={language}
        kind={type}
        disabled={busy}
        change={isNew ? form.changeKind : undefined}
      />
      <KindOff {...part} />
      <div ref={useNameBox(name)} className={styles.part}>
        <Words {...part} />
      </div>
      {/* Folds open by what a kind starts with, so each kind has its own. */}
      <Kind key={`kind:${type}`} {...part} />
      <Worth {...part} />
      <PlaceTime key={`place:${type}`} {...part} />
      <MoreOptions key={`more:${type}`} {...part} />
    </>
  );
}
