"use client";

import { PASSPORT_STEPS_MAX, toWesternDigits, type QuestType } from "@questify/shared";
import type { ReactNode } from "react";
import { Segments } from "#src/components/event/Choices.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import styles from "#src/components/quests/form.module.css";
import { GameFields } from "#src/components/quests/GameFields.tsx";
import { PinFields } from "#src/components/quests/PinFields.tsx";
import { QuestNumber, numberIn, type QuestPart } from "#src/components/quests/quest-part.tsx";
import { QuizFields, SurveyFields } from "#src/components/quests/QuestionList.tsx";
import { VoteFields } from "#src/components/quests/VoteFields.tsx";
import { WordRows } from "#src/components/quests/WordRows.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  listIn,
  newCode,
  newItem,
  withSteps,
  withWords,
  without,
  wordsIn,
  type Config,
} from "#src/lib/quest-config.ts";
import type { FormStep } from "#src/lib/quests.ts";
import { Button } from "#src/ui/Button.tsx";
import { Checkbox, Field, FieldGroup, InlineControls, Input } from "#src/ui/Field.tsx";

const HINT_LIMIT = 200;
const MESSAGE_LIMIT = 500;

const textIn = (config: Config, key: string): string =>
  typeof config[key] === "string" ? config[key] : "";

/** The code players type, one made up at a press, and where they find it. Members of the team see it; players never do. */
function CodeFields({ place: { language }, form, busy }: QuestPart) {
  const t = useTranslator(language);
  const { config } = form.draft;
  const code = textIn(config, "code");
  const hint = wordsIn(config["hint"]);
  const setCode = (next: string) => form.configure({ ...config, code: next });
  return (
    <>
      <Field label={t("quests.field.code")} error={form.problem("code", code === "")}>
        <InlineControls>
          <Input
            className={styles.code}
            dir="ltr"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={32}
            value={code}
            disabled={busy}
            onBlur={form.checked.leave("code")}
            onChange={({ target }) => setCode(toWesternDigits(target.value))}
          />
          <Button disabled={busy} onClick={() => setCode(newCode())}>
            {t("editors.quest.makeCode")}
          </Button>
        </InlineControls>
      </Field>
      <TwoLanguages
        language={language}
        labels={{ ar: t("quests.field.hintAr"), en: t("quests.field.hintEn") }}
        texts={{ ar: hint.ar ?? "", en: hint.en ?? "" }}
        limit={HINT_LIMIT}
        disabled={busy}
        change={(lang, text) => {
          const words = withWords(hint, lang, text);
          form.configure(
            Object.keys(words).length === 0 ? without(config, "hint") : { ...config, hint: words },
          );
        }}
      />
    </>
  );
}

const ACCEPTS = [
  { value: "text", takes: ["text"], word: "quests.submission.acceptsText" },
  { value: "photo", takes: ["photo"], word: "quests.submission.acceptsPhoto" },
  { value: "either", takes: ["text", "photo"], word: "quests.submission.acceptsEither" },
] as const;

/** What players send (T-301, T-301b), and whether the team looks at it first. Photos only where they can be kept. */
function SubmissionFields({ place: { language }, form, busy, around }: QuestPart) {
  const t = useTranslator(language);
  const { config } = form.draft;
  const accepts = listIn(config, "accepts") as readonly unknown[];
  const photo = accepts.includes("photo");
  const value = photo ? (accepts.includes("text") ? "either" : "photo") : "text";
  // A saved quest carries what it takes; a new one says it with its first change.
  const set = (change: Config) =>
    form.configure({ ...config, accepts: accepts.length === 0 ? ["text"] : accepts, ...change });
  return (
    <>
      {around.photos || photo ? (
        <Segments
          legend={t("quests.submission.accepts")}
          options={ACCEPTS.map((one) => ({ value: one.value, label: t(one.word) }))}
          value={value}
          disabled={busy}
          change={(chosen) =>
            set({ accepts: ACCEPTS.find((one) => one.value === chosen)?.takes ?? ["text"] })
          }
        />
      ) : null}
      <FieldGroup layout="choices">
        <Checkbox
          label={t("quests.submission.autoApprove")}
          checked={config["autoApprove"] === true}
          disabled={busy}
          onChange={({ target }) => set({ autoApprove: target.checked })}
        />
        <Checkbox
          label={t("quests.submission.resubmit")}
          checked={config["resubmit"] === true}
          disabled={busy}
          onChange={({ target }) => set({ resubmit: target.checked })}
        />
      </FieldGroup>
    </>
  );
}

/** The message players share from their phone, and a link that goes with it (T-303, ADR-199). */
function ShareFields({ place: { language }, form, busy }: QuestPart) {
  const t = useTranslator(language);
  const { config } = form.draft;
  const message = wordsIn(config["message"]);
  const blank = message.ar === undefined && message.en === undefined;
  return (
    <>
      <TwoLanguages
        language={language}
        labels={{ ar: t("quests.share.messageAr"), en: t("quests.share.messageEn") }}
        texts={{ ar: message.ar ?? "", en: message.en ?? "" }}
        error={form.problem("message", blank)}
        limit={MESSAGE_LIMIT}
        rows={3}
        disabled={busy}
        leave={form.checked.leave("message")}
        change={(lang, text) =>
          form.configure({ ...config, message: withWords(message, lang, text) })
        }
      />
      <Field label={t("editors.quest.link")} error={form.problem("link")}>
        <Input
          type="url"
          dir="ltr"
          autoComplete="off"
          maxLength={300}
          placeholder="https://"
          value={textIn(config, "link")}
          disabled={busy}
          onBlur={form.checked.leave("link")}
          onChange={({ target }) => {
            const link = target.value.trim();
            form.configure(link === "" ? without(config, "link") : { ...config, link });
          }}
        />
      </Field>
    </>
  );
}

/** A stamp card (T-304b, FR-224): its steps, each with a printed code of its own, and how many of them finish it. */
function PassportFields(part: QuestPart) {
  const { place, form } = part;
  const t = useTranslator(place.language);
  const { config } = form.draft;
  const steps = listIn<FormStep>(config, "steps");
  return (
    <>
      <FieldGroup legend={t("quests.passport.steps")}>
        <WordRows
          part={part}
          label={t("quests.passport.steps")}
          nameOf={(number) => t("editors.quest.step", { number })}
          fieldOf={(id) => `step:${id}`}
          items={steps}
          least={1}
          most={PASSPORT_STEPS_MAX}
          addLabel={t("quests.passport.addStep")}
          removeLabel={(number) => t("quests.passport.removeStep", { number })}
          make={newItem}
          change={(next) => form.configure(withSteps(config, next))}
        />
      </FieldGroup>
      {steps.length > 1 ? (
        <QuestNumber
          part={part}
          field="needed"
          label={t("quests.passport.needed")}
          value={numberIn(config, "needed")}
          change={(needed) => form.configure({ ...config, needed })}
        />
      ) : null}
    </>
  );
}

/** Meeting others (T-303c, ADR-210): how many people pay on one day, and in all of the event. */
function MeetFields(part: QuestPart) {
  const { place, form } = part;
  const t = useTranslator(place.language);
  const { config, repeatCap } = form.draft;
  return (
    <FieldGroup layout="columns">
      <QuestNumber
        part={part}
        field="dailyCap"
        label={t("editors.quest.perDay")}
        value={numberIn(config, "dailyCap")}
        change={(dailyCap) => form.configure({ ...config, dailyCap })}
      />
      <QuestNumber
        part={part}
        field="repeatCap"
        label={t("editors.quest.inTotal")}
        value={repeatCap}
        change={(total) => form.set({ repeatCap: total })}
      />
    </FieldGroup>
  );
}

/** A kind with nothing of its own to set: a scan, or a challenge somebody of the team confirms. */
const nothing = (): ReactNode => null;

/**
 * What each kind asks for of its own (FR-1505). Typed by the registry's names, so a kind added there without its fields
 * here fails the type check.
 */
export const KIND_FIELDS: Readonly<Record<QuestType, (part: QuestPart) => ReactNode>> = {
  scan_qr: nothing,
  enter_code: CodeFields,
  submission: SubmissionFields,
  vote: VoteFields,
  quiz: QuizFields,
  challenge: nothing,
  survey: SurveyFields,
  share: ShareFields,
  passport: PassportFields,
  location: PinFields,
  meet: MeetFields,
  game: GameFields,
};
