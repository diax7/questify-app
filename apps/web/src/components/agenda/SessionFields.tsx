"use client";

import {
  SESSION_ACCESS,
  SESSION_KINDS,
  SESSION_LIMITS,
  termFor,
  zoneLabel,
  type Language,
  type TeamSession,
} from "@questify/shared";
import { PlaceField } from "#src/components/agenda/PlaceField.tsx";
import { titleIn } from "#src/components/agenda/SessionMark.tsx";
import type { SessionForm } from "#src/components/agenda/use-session-form.ts";
import { Segments } from "#src/components/event/Choices.tsx";
import { Fold } from "#src/components/event/Fold.tsx";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { NumberBox } from "#src/components/organizer/NumberBox.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import type { PlaceNames } from "#src/lib/agenda-lanes.ts";
import { textFor, type QuestView } from "#src/lib/quests.ts";
import { titleMissing } from "#src/lib/session-form.ts";
import { movedEnd, movedStart } from "#src/lib/wall-clock.ts";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Checkbox, Field, FieldGroup, Select, Textarea } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";

export type FieldsProps = Readonly<{
  language: Language;
  form: SessionForm;
  zone: string;
  places: readonly PlaceNames[];
  quests: readonly QuestView[];
  /** The other sessions in the same place at the same time, as it is typed now. */
  clashes: readonly TeamSession[];
  /** Somebody was checked in already: a change of the points is not for them. */
  attended: boolean;
  busy: boolean;
}>;

/** From when until when, in the event's own time. */
function When({ language, form, zone, clashes, busy }: FieldsProps) {
  const t = useTranslator(language);
  const { typed, set, checked, problem } = form;
  return (
    <>
      <FieldGroup layout="columns">
        <Field
          label={t("sessions.page.startsAt")}
          help={zoneLabel(zone, language)}
          error={problem("startsAt", typed.startsAt === "")}
        >
          <DateTimeInput
            language={language}
            value={typed.startsAt}
            disabled={busy}
            onBlur={checked.leave("startsAt")}
            onChange={({ target }) => set(movedStart(typed, target.value))}
          />
        </Field>
        <Field label={t("sessions.page.endsAt")} error={problem("endsAt", typed.endsAt === "")}>
          <DateTimeInput
            language={language}
            value={typed.endsAt}
            disabled={busy}
            onBlur={checked.leave("endsAt")}
            onChange={({ target }) => set(movedEnd(typed, target.value))}
          />
        </Field>
      </FieldGroup>
      {clashes.map((other) => (
        <Notice key={other.id} tone="warning">
          {t("program.agenda.clash", { title: titleIn(other, language) })}
        </Notice>
      ))}
    </>
  );
}

/** How many can register and until when, and whether the door takes others too. */
function Registration({ language, form, busy }: FieldsProps) {
  const t = useTranslator(language);
  const { typed, set, checked, problem } = form;
  return (
    <>
      <FieldGroup layout="columns">
        <Field label={t("sessions.page.seats")} error={problem("seats")}>
          <NumberBox
            value={typed.seats}
            placeholder={t("sessions.page.seatsNone")}
            disabled={busy}
            onBlur={checked.leave("seats")}
            change={(seats) => set({ seats })}
          />
        </Field>
        <Field label={t("sessions.page.closesAt")} error={problem("closesAt")}>
          <DateTimeInput
            language={language}
            value={typed.closesAt}
            disabled={busy}
            onBlur={checked.leave("closesAt")}
            onChange={({ target }) => set({ closesAt: target.value })}
          />
        </Field>
      </FieldGroup>
      <Checkbox
        label={t("sessions.page.walkIns")}
        checked={typed.walkIns}
        disabled={busy}
        onChange={({ target }) => set({ walkIns: target.checked })}
      />
    </>
  );
}

/** What happens at the door: who may come in, and what a check-in gives. */
function Door(props: FieldsProps) {
  const { language, form, attended, busy } = props;
  const t = useTranslator(language);
  const currency = termFor(useEventTerms().currency, language);
  const { typed, set, checked, problem } = form;
  return (
    <DrawerPart title={t("program.agenda.door")}>
      <Segments
        legend={t("sessions.page.access")}
        options={SESSION_ACCESS.map((access) => ({
          value: access,
          label: t(`sessions.page.access.${access}`),
        }))}
        value={typed.access}
        error={problem("access")}
        disabled={busy}
        change={(access) => set({ access })}
      />
      {typed.access === "registration" ? <Registration {...props} /> : null}
      <Field
        label={t("sessions.page.points", { currency })}
        info={attended ? infoTip(t, "sessions.page.pointsNote") : undefined}
        error={problem("points")}
      >
        <NumberBox
          value={typed.points}
          placeholder="0"
          disabled={busy}
          onBlur={checked.leave("points")}
          change={(points) => set({ points })}
        />
      </Field>
    </DrawerPart>
  );
}

/** What few sessions need: a longer text, a reminder, and a quest that goes with it. */
function More({ language, form, quests, busy }: FieldsProps) {
  const t = useTranslator(language);
  const { typed, set, checked, problem } = form;
  const used = [typed.descriptionAr, typed.descriptionEn, typed.questId].some(
    (text) => text !== "",
  );
  return (
    <Fold title={t("editors.quest.more")} open={used}>
      <TwoLanguages
        language={language}
        labels={{ ar: t("sessions.page.descriptionAr"), en: t("sessions.page.descriptionEn") }}
        texts={{ ar: typed.descriptionAr, en: typed.descriptionEn }}
        error={problem("description")}
        limit={SESSION_LIMITS.description}
        rows={4}
        disabled={busy}
        change={(lang, text) =>
          set(lang === "ar" ? { descriptionAr: text } : { descriptionEn: text })
        }
      />
      {typed.access === "registration" ? (
        <Field label={t("sessions.page.reminder")} error={problem("reminderMinutes")}>
          <NumberBox
            value={typed.reminderMinutes}
            placeholder={String(SESSION_LIMITS.reminderMinutes.default)}
            disabled={busy}
            onBlur={checked.leave("reminderMinutes")}
            change={(reminderMinutes) => set({ reminderMinutes })}
          />
        </Field>
      ) : null}
      {quests.length === 0 ? null : (
        <Field label={t("sessions.page.quest")} error={problem("questId")}>
          <Select
            value={typed.questId}
            disabled={busy}
            onChange={({ target }) => set({ questId: target.value })}
          >
            <option value="">{t("sessions.page.questNone")}</option>
            {quests.map(({ id, title }) => (
              <option key={id} value={id}>
                {textFor(title, language)}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </Fold>
  );
}

/** What it is, when and where, who speaks, and what happens at the door. */
export function SessionFields(props: FieldsProps) {
  const { language, form, places, busy } = props;
  const t = useTranslator(language);
  const { typed, set, checked, problem } = form;
  return (
    <>
      <TwoLanguages
        language={language}
        labels={{ ar: t("sessions.page.titleAr"), en: t("sessions.page.titleEn") }}
        texts={{ ar: typed.titleAr, en: typed.titleEn }}
        error={problem("title", titleMissing(typed))}
        limit={SESSION_LIMITS.title}
        disabled={busy}
        change={(lang, text) => set(lang === "ar" ? { titleAr: text } : { titleEn: text })}
        leave={checked.leave("title")}
      />
      <Segments
        legend={t("sessions.page.kind")}
        options={SESSION_KINDS.map((kind) => ({
          value: kind,
          label: t(`sessions.page.kind.${kind}`),
        }))}
        value={typed.kind}
        disabled={busy}
        change={(kind) => set({ kind })}
      />
      <When {...props} />
      <PlaceField language={language} form={form} places={places} busy={busy} />
      <Field label={t("sessions.page.speakers")} error={problem("speakers")}>
        <Textarea
          rows={2}
          dir="auto"
          value={typed.speakers}
          disabled={busy}
          onBlur={checked.leave("speakers")}
          onChange={({ target }) => set({ speakers: target.value })}
        />
      </Field>
      <Door {...props} />
      <More {...props} />
    </>
  );
}
