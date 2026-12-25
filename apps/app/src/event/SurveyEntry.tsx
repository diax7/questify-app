import { EXPEDITION as c, SURVEY_TEXT_MAX, formatNumber } from "@questify/shared";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Alarm } from "#src/components/Controls.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { ChoiceList } from "#src/event/ChoiceList.tsx";
import type { EntryProps } from "#src/event/entry.ts";
import { LongField } from "#src/event/LongField.tsx";
import { SendButton } from "#src/event/SendButton.tsx";
import { useSending } from "#src/event/sending.ts";
import {
  RATINGS,
  answersOf,
  fetchSurvey,
  missingAnswers,
  sendSurvey,
  type SurveyDraft,
  type SurveyQuestion,
  type SurveyView,
} from "#src/event/survey-share.ts";
import { useRefusal } from "#src/event/use-refusal.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { sounds } from "#src/platform/sound.ts";
import { useRead } from "#src/questify/use-read.ts";

type Answer = string | number;

type InputProps = Readonly<{
  /** The question itself, as the name of what answers it. */
  label: string;
  value: Answer | undefined;
  disabled: boolean;
  onChange: (value: Answer) => void;
}>;

/** One to five, lit up to the one that was taken; each says its number to a screen reader. */
function Rating({ label, value, disabled, onChange }: InputProps) {
  const { t, language } = useI18n();
  const taken = typeof value === "number" ? value : 0;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={s.ratings}>
      {RATINGS.map((rating) => (
        <Pressable
          key={rating}
          accessibilityRole="radio"
          accessibilityLabel={t("play.survey.ratingLabel", { rating, max: RATINGS.length })}
          accessibilityState={{ checked: taken === rating, disabled }}
          disabled={disabled}
          onPress={() => {
            sounds.cue("tap");
            onChange(rating);
          }}
          style={({ pressed }) => [s.rating, rating <= taken && s.lit, pressed && s.pressed]}
        >
          <AppText variant="label" style={s.number}>
            {formatNumber(rating, language)}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

/** The one of its choices, one to five, or a text of the player's own. */
function AnswerInput({ question, ...input }: InputProps & Readonly<{ question: SurveyQuestion }>) {
  const { label, value, disabled, onChange } = input;
  switch (question.kind) {
    case "choice":
      return (
        <ChoiceList
          label={label}
          choices={question.choices ?? []}
          chosen={typeof value === "string" ? [value] : []}
          disabled={disabled}
          onChoose={onChange}
        />
      );
    case "rating":
      return <Rating {...input} />;
    case "text":
      return (
        <LongField
          label={label}
          value={typeof value === "string" ? value : ""}
          max={SURVEY_TEXT_MAX}
          disabled={disabled}
          onChange={onChange}
        />
      );
  }
}

function Question({
  question,
  marked,
  ...input
}: Omit<InputProps, "label"> & Readonly<{ question: SurveyQuestion; marked: boolean }>) {
  const { t, language } = useI18n();
  const label = `${textIn(question.text, language)}${question.required ? " *" : ""}`;
  return (
    <View style={s.question}>
      {question.kind === "text" ? null : <AppText variant="label">{label}</AppText>}
      <AnswerInput question={question} label={label} {...input} />
      {marked ? <Alarm text={t("play.survey.checkThis")} /> : null}
    </View>
  );
}

/** What was answered so far, and which questions still want an answer or were not taken as they are. */
function useDraft() {
  const [draft, setDraft] = useState<SurveyDraft>({});
  const [marked, setMarked] = useState<readonly string[]>([]);
  const change = (id: string, value: Answer) => {
    setDraft((current) => ({ ...current, [id]: value }));
    setMarked((current) => current.filter((other) => other !== id));
  };
  return { draft, marked, mark: setMarked, change };
}

function Form({ quest, onPaid, onRefused, view }: EntryProps & Readonly<{ view: SurveyView }>) {
  const { t, language } = useI18n();
  const { busy, send } = useSending();
  const { draft, marked, mark, change } = useDraft();
  const [missing, setMissing] = useState(false);
  const { refuse, ...refusal } = useRefusal();
  const { questions } = view;
  const count = t("play.quiz.questions", { count: formatNumber(questions.length, language) });
  const sendAll = async () => {
    const open = missingAnswers(questions, draft);
    mark(open);
    setMissing(open.length > 0);
    refuse(null);
    if (open.length > 0) return;
    const answers = answersOf(questions, draft);
    const answer = await send(JSON.stringify(answers), (key) =>
      sendSurvey(api.session, quest.id, answers, key),
    );
    if (answer === null) return;
    if (answer.kind === "voted") {
      onPaid(answer);
      return;
    }
    mark("question" in answer && answer.question !== undefined ? [answer.question] : []);
    refuse(answer);
    onRefused(answer);
  };
  return (
    <>
      <InfoTip info={t("play.survey.private")} subject={count}>
        <Tag icon="help-circle-outline" label={count} />
      </InfoTip>
      <View style={s.questions}>
        {questions.map((question) => (
          <Question
            key={question.id}
            question={question}
            value={draft[question.id]}
            disabled={busy}
            marked={marked.includes(question.id)}
            onChange={(value) => change(question.id, value)}
          />
        ))}
      </View>
      {missing && marked.length > 0 ? <Alarm text={t("play.survey.missing")} /> : null}
      <SendButton
        refusal={refusal}
        label={t("play.survey.send")}
        busy={busy}
        onPress={() => void sendAll()}
      />
    </>
  );
}

/** A survey (FR-214): one form, answered once; only the event's organizer sees the answers. */
export function SurveyEntry(entry: EntryProps) {
  const { quest } = entry;
  const read = useRead(async () => (await fetchSurvey(api.session, quest.id)) ?? null, [quest.id]);
  if (quest.state !== "open") return null;
  return (
    <Loaded read={read} size="section">
      {(view) => (view.answered ? null : <Form {...entry} view={view} />)}
    </Loaded>
  );
}

const s = StyleSheet.create({
  questions: { gap: 24 },
  question: { gap: 10 },
  ratings: { flexDirection: "row", gap: 8 },
  rating: {
    flex: 1,
    minHeight: 56,
    maxWidth: 84,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    borderWidth: 2,
    borderColor: c.rule,
    backgroundColor: c.ivory,
  },
  lit: { borderColor: c.brassInk, backgroundColor: c.gleam },
  pressed: { transform: [{ scale: 0.94 }] },
  number: { fontSize: 20, lineHeight: 28 },
});
