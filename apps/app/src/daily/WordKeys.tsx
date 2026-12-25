import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, type DailyLanguage } from "@questify/shared";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import type { Mark } from "#src/daily/daily-state.ts";
import { gridDirection, KEY_ROWS, tileLetter } from "#src/daily/keyboard.ts";
import { FACES, SIGNS } from "#src/daily/tiles.ts";
import type { WordBoard } from "#src/daily/word-board.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Breathe } from "#src/motion/Breathe.tsx";
import { sounds } from "#src/platform/sound.ts";

type KeyFace = Readonly<{ ground: string; edge: string; border?: string }>;
const PLAIN: KeyFace = { ground: c.page, edge: "#B8965F" };
const SEND: KeyFace = { ground: c.pine, edge: c.actionShadow, border: c.gold };
const TAKE: KeyFace = { ground: "#8A6540", edge: "#4A3319" };

/** One key. It takes a touch in all of its place, the air around it too, and goes down under the finger. */
function Key({
  width,
  height,
  face,
  label,
  disabled,
  onPress,
  children,
}: Readonly<{
  width: number;
  height: number;
  face: KeyFace;
  label: string;
  disabled: boolean;
  onPress: () => void;
  children: ReactNode;
}>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        sounds.cue("tap");
        onPress();
      }}
      style={{ width, height, paddingHorizontal: 2, paddingBottom: 5 }}
    >
      {({ pressed }) => (
        <View
          style={[
            s.cap,
            {
              backgroundColor: face.ground,
              boxShadow: `inset 0 1px 0 #FFFFFF4D, 0 ${pressed ? 1 : 3}px 0 ${face.edge}`,
              transform: [{ translateY: pressed ? 2 : 0 }],
            },
            face.border === undefined ? null : { borderWidth: 1.5, borderColor: face.border },
          ]}
        >
          {children}
        </View>
      )}
    </Pressable>
  );
}

function LetterKey({
  letter,
  language,
  mark,
  board,
  disabled,
  onPress,
}: Readonly<{
  letter: string;
  language: DailyLanguage;
  mark: Mark | undefined;
  board: WordBoard;
  disabled: boolean;
  onPress: () => void;
}>) {
  const { t } = useI18n();
  const shown = tileLetter(language, letter);
  const label =
    mark === undefined
      ? shown
      : t("daily.word.tile", { letter: shown, mark: t(SIGNS[mark].label) });
  const ink = mark === undefined ? c.ink : FACES[mark].ink;
  return (
    <Key
      {...board.key}
      face={mark === undefined ? PLAIN : FACES[mark]}
      label={label}
      disabled={disabled}
      onPress={onPress}
    >
      <AppText variant="label" maxFontSizeMultiplier={1.15} style={[s.letter, { color: ink }]}>
        {shown}
      </AppText>
      {mark === undefined ? null : (
        <Ionicons name={SIGNS[mark].sign} size={9} color={ink} style={s.sign} aria-hidden />
      )}
    </Key>
  );
}

type Tool = ComponentProps<typeof Ionicons>["name"];

function Tools({ icon, flip, color }: Readonly<{ icon: Tool; flip: boolean; color: string }>) {
  return (
    <Ionicons
      name={icon}
      size={21}
      color={color}
      style={flip ? { transform: [{ scaleX: -1 }] } : undefined}
      aria-hidden
    />
  );
}

/**
 * The app's own keys: every letter of the word's language in its reading direction (ADR-310), with Enter and Delete at
 * the two ends of the last row (PG-21). Enter comes alive once the word is full. A key wears what is known about its letter.
 */
export function WordKeys({
  language,
  board,
  marks,
  full,
  busy,
  onLetter,
  onDelete,
  onEnter,
}: Readonly<{
  language: DailyLanguage;
  board: WordBoard;
  marks: ReadonlyMap<string, Mark>;
  /** Five letters are typed. */
  full: boolean;
  busy: boolean;
  onLetter: (letter: string) => void;
  onDelete: () => void;
  onEnter: () => void;
}>) {
  const { t } = useI18n();
  const rows = KEY_ROWS[language];
  const flip = gridDirection(language) === "rtl";
  const end = { width: board.end, height: board.key.height, disabled: busy };
  return (
    <View accessibilityLabel={t("daily.word.keyboard")} style={s.keys}>
      {rows.map((row, index) => {
        const last = index === rows.length - 1;
        return (
          <Directed key={row.join("")} direction={gridDirection(language)} style={s.row}>
            {last ? (
              <Breathe active={full && !busy} grow={0.05} style={full ? undefined : s.resting}>
                <Key {...end} face={SEND} label={t("daily.word.enter")} onPress={onEnter}>
                  <Tools icon="return-down-back" flip={flip} color={c.cream} />
                </Key>
              </Breathe>
            ) : null}
            {row.map((letter) => (
              <LetterKey
                key={letter}
                letter={letter}
                language={language}
                mark={marks.get(letter)}
                board={board}
                disabled={busy}
                onPress={() => onLetter(letter)}
              />
            ))}
            {last ? (
              <Key {...end} face={TAKE} label={t("daily.word.delete")} onPress={onDelete}>
                <Tools icon="backspace-outline" flip={flip} color={c.cream} />
              </Key>
            ) : null}
          </Directed>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  keys: { alignItems: "center" },
  row: { flexDirection: "row" },
  cap: { flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 9 },
  letter: { fontSize: 18, lineHeight: 27, letterSpacing: 0 },
  sign: { position: "absolute", top: 3, end: 3, opacity: 0.85 },
  resting: { opacity: 0.62 },
});
