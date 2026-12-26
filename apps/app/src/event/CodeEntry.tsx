import { EXPEDITION as c } from "@questify/shared";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Field } from "#src/components/Controls.tsx";
import type { EntryProps } from "#src/event/entry.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { clueTokens } from "#src/event/journal.ts";
import { scanReading } from "#src/event/location.ts";
import { useLocationReader } from "#src/event/LocationEntry.tsx";
import { completeQuest } from "#src/event/quests-api.ts";
import { SendButton } from "#src/event/SendButton.tsx";
import { useSending } from "#src/event/sending.ts";
import { useRefusal } from "#src/event/use-refusal.ts";
import { LONGEST, useBackInBox, useTyped } from "#src/event/use-typed-code.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { sounds } from "#src/platform/sound.ts";

const SHORTEST = 4;

/** A clue that hides the code in the first letter of each word: a tap on a word types its letter. */
function CluePlaque({
  words,
  disabled,
  onLetter,
}: Readonly<{ words: readonly string[]; disabled: boolean; onLetter: (letter: string) => void }>) {
  if (words.length === 0) return null;
  return (
    <Directed direction="ltr" style={s.plaque}>
      {words.map((word, at) => (
        <Pressable
          // oxlint-disable-next-line react/no-array-index-key -- a word may stand in a clue twice, and none ever moves
          key={at}
          accessibilityRole="button"
          accessibilityLabel={word}
          disabled={disabled}
          onPress={() => {
            sounds.cue("tap");
            onLetter(word.charAt(0).toUpperCase());
          }}
          style={({ pressed }) => [s.word, pressed && s.pressed]}
        >
          <AppText variant="title" style={s.letters}>
            <AppText variant="title" style={s.first}>
              {word.charAt(0)}
            </AppText>
            {word.slice(1)}
          </AppText>
        </Pressable>
      ))}
    </Directed>
  );
}

/** A quest finished by typing its code (FR-202, FR-1742). A wrong code stays in the field to be put right. */
export function CodeEntry({ quest, onPaid, onRefused }: EntryProps) {
  const { t, language } = useI18n();
  const { scanPositions } = useEvent();
  const reader = useLocationReader();
  const { busy, send } = useSending();
  const { refuse, ...refusal } = useRefusal();
  const { code, other, edit } = useTyped(() => refuse(null));
  const box = useBackInBox(refusal.refused, busy);
  if (quest.state !== "open") return null;
  const wrong = refusal.refused?.kind === "wrong_code";
  const check = async () => {
    if (code.length < SHORTEST || refusal.wait !== null) return;
    const answer = await send(code, async (key) => {
      const position = await scanReading(reader ?? null, scanPositions, Date.now);
      const proof = { type: "code", code, ...(position === null ? {} : { position }) } as const;
      return completeQuest(api.session, quest.id, proof, key);
    });
    if (answer === null) return;
    if (answer.kind === "completed") {
      onPaid(answer);
      return;
    }
    if (answer.kind === "wrong_code") {
      sounds.cue("warn");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    }
    refuse(answer);
    onRefused(answer);
  };
  return (
    <>
      <CluePlaque
        words={clueTokens(textIn(quest.description, language))}
        disabled={busy || code.length >= LONGEST}
        onLetter={(letter) => edit(code + letter)}
      />
      <View style={s.typed}>
        <Field
          ref={box}
          label={t("questsTab.codeLabel")}
          value={code}
          editable={!busy}
          onChangeText={edit}
          onSubmitEditing={() => void check()}
          selectTextOnFocus={wrong}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect={false}
          style={[s.code, wrong && s.wrong]}
        />
        {other ? (
          <AppText accessibilityRole="alert" style={s.other}>
            {t("town.englishLetters")}
          </AppText>
        ) : null}
      </View>
      <SendButton
        refusal={refusal}
        label={t(busy ? "journal.check" : "questsTab.submit")}
        busy={busy}
        disabled={code.length < SHORTEST}
        onPress={() => void check()}
      />
    </>
  );
}

const s = StyleSheet.create({
  plaque: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: 3,
    paddingVertical: 5,
    borderWidth: 1,
    borderRadius: 17,
    borderColor: c.rule,
    backgroundColor: c.cream,
    boxShadow: "0 2px 0 #BA854529",
  },
  word: {
    maxWidth: "100%",
    minWidth: c.target,
    minHeight: c.target,
    paddingHorizontal: 7,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
  },
  pressed: { backgroundColor: c.sand, transform: [{ translateY: 2 }, { scale: 0.94 }] },
  letters: { fontSize: 19, writingDirection: "ltr" },
  first: { fontSize: 19, color: c.pine, textDecorationLine: "underline" },
  typed: { gap: 6 },
  other: { textAlign: "center", color: c.error },
  code: {
    minHeight: 56,
    fontSize: 22,
    letterSpacing: 3,
    textAlign: "center",
    writingDirection: "ltr",
  },
  wrong: { borderColor: c.error, borderWidth: 2 },
});
