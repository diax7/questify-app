import { EXPEDITION as c, joinFieldLabel, joinOptionLabel } from "@questify/shared";
import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Alarm, Field } from "#src/components/Controls.tsx";
import { useBring } from "#src/components/PageBody.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { ANSWER_MAX, type Typed } from "#src/join/answers.ts";
import type { JoinField } from "#src/join/join-api.ts";
import { pointedText, type Pointed } from "#src/join/pointed.ts";
import { sounds } from "#src/platform/sound.ts";

type AnswerProps = Readonly<{
  field: JoinField;
  label: string;
  value: string;
  onAnswer: (value: string) => void;
}>;

/** The field for a player's full name: who will see it stands at it (FR-1842). */
export const asksFullName = ({ kind }: JoinField): boolean => kind === "full_name";

/** A choice (ADR-171): one of the organizer's options, each as large as a thumb. */
function Choices({ field, label, value, onAnswer }: AnswerProps) {
  const { language } = useI18n();
  return (
    <View style={s.choices}>
      <AppText variant="label">{label}</AppText>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={s.options}>
        {(field.options ?? []).map((option) => {
          const chosen = option.id === value;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen }}
              onPress={() => {
                sounds.cue("tap");
                onAnswer(option.id);
              }}
              style={[s.option, chosen && s.chosen]}
            >
              <AppText variant="label" style={[s.word, chosen && s.chosenWord]}>
                {joinOptionLabel(option, language)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Written({ field, label, value, onAnswer }: AnswerProps) {
  const name = asksFullName(field);
  return (
    <Field
      label={label}
      value={value}
      maxLength={ANSWER_MAX}
      autoComplete={name ? "name" : "off"}
      textContentType={name ? "name" : "none"}
      onChangeText={onAnswer}
      style={s.written}
    />
  );
}

type AskedProps = Omit<AnswerProps, "label"> &
  Readonly<{
    pointed: Pointed | undefined;
    /** Who will see the answer. */
    seenBy: string | undefined;
  }>;

/** One question of the organizer's. What is wrong with its answer stands under it, and the page brings both into view. */
function Asked({ field, value, onAnswer, pointed, seenBy }: AskedProps) {
  const { t, language } = useI18n();
  const place = useRef<View>(null);
  const bring = useBring();
  const wrong = pointed?.field === field.id ? pointed : undefined;
  useEffect(() => {
    if (wrong !== undefined) bring(place.current, "whole");
  }, [wrong, bring]);
  const name = joinFieldLabel(field, language);
  const label = field.required ? name : `${name} ${t("joinCard.optional")}`;
  const said = pointedText(pointed, field.id, language, t("joinCard.fillField"));
  const Answer = field.options === null ? Written : Choices;
  return (
    <View ref={place} collapsable={false} style={s.asked}>
      <Answer field={field} label={label} value={value} onAnswer={onAnswer} />
      {said === undefined ? null : <Alarm text={said} />}
      {seenBy === undefined ? null : (
        <AppText muted style={s.seen}>
          {seenBy}
        </AppText>
      )}
    </View>
  );
}

/** What the organizer asks before a person joins (FR-130), in their order. */
export function CardFields({
  fields,
  nameSeenBy,
  typed,
  pointed,
  onType,
}: Readonly<{
  fields: readonly JoinField[];
  /** The server's sentence about who will see a full name; undefined when the event shows user names. */
  nameSeenBy: string | undefined;
  typed: Typed;
  /** The field the app or the server points at, with the server's words when it has some (ADR-817). */
  pointed: Pointed | undefined;
  onType: (field: string, value: string) => void;
}>) {
  return fields.map((field) => (
    <Asked
      key={field.id}
      field={field}
      value={typed[field.id] ?? ""}
      onAnswer={(value) => onType(field.id, value)}
      pointed={pointed}
      seenBy={asksFullName(field) ? nameSeenBy : undefined}
    />
  ));
}

const s = StyleSheet.create({
  asked: { gap: 8 },
  written: { minHeight: 52 },
  seen: { fontSize: 14, lineHeight: 21, paddingHorizontal: 2 },
  choices: { gap: 8 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: c.edge,
    backgroundColor: c.ivory,
  },
  word: { fontSize: 15, lineHeight: 23 },
  chosen: { borderColor: c.pine, backgroundColor: c.pine },
  chosenWord: { color: c.cream },
});
