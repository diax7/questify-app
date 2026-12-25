import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import { LARGE_WORDS, useWordScale } from "#src/components/TextRoom.tsx";
import { OnTone } from "#src/components/Tone.tsx";

/**
 * `ivory` holds content, `plain` groups without weight, `night` is kept for the few moments that shine (a pass, a
 * finale, a live drop): text on it turns cream by itself.
 */
export type CardTone = "ivory" | "plain" | "night" | "glow";

type CardProps = Readonly<{
  children: ReactNode;
  tone?: CardTone;
  /** Makes the whole card one button; `label` names it when its words do not. */
  onPress?: (() => void) | undefined;
  label?: string | undefined;
  hint?: string | undefined;
  /** No inner space, for a card that starts with a picture. */
  bare?: boolean;
  style?: StyleProp<ViewStyle>;
}>;

/** The one raised surface of the app (`docs/design/LANTERN_TRAIL.md`). */
export function Card({
  children,
  tone = "ivory",
  onPress,
  label,
  hint,
  bare = false,
  style,
}: CardProps) {
  const shape = [s.card, s[tone], bare && s.bare, style];
  const inside = <OnTone tone={tone === "night" ? "night" : "paper"}>{children}</OnTone>;
  if (onPress === undefined) return <View style={shape}>{inside}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [...shape, pressed && s.pressed]}
    >
      {inside}
    </Pressable>
  );
}

/**
 * A titled part of a page, with one way to see the rest. With large words that way moves under the title. `info` is a rule
 * of the whole part that a person truly needs, behind an info button (ADR-370); `end` is a fact of it at the end of the
 * title's line, such as how many are taken.
 */
export function Section({
  title,
  info,
  end,
  action,
  children,
}: Readonly<{
  title: string;
  info?: string | undefined;
  end?: ReactNode;
  action?: Readonly<{ label: string; onPress: () => void }> | undefined;
  children: ReactNode;
}>) {
  const large = useWordScale() >= LARGE_WORDS;
  const fills = [s.fills, large && s.own];
  const name = (
    <AppText
      variant="title"
      accessibilityRole="header"
      style={[s.title, info === undefined && fills]}
    >
      {title}
    </AppText>
  );
  return (
    <View style={s.section}>
      <View style={[s.head, large && s.wraps]}>
        {info === undefined ? (
          name
        ) : (
          <View style={fills}>
            <InfoTip info={info} subject={title}>
              {name}
            </InfoTip>
          </View>
        )}
        {end}
        {action === undefined ? null : <Button kind="text" {...action} />}
      </View>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  card: { gap: 10, padding: 16, borderRadius: 20, borderWidth: 1, overflow: "hidden" },
  bare: { padding: 0, gap: 0 },
  ivory: {
    backgroundColor: c.ivory,
    borderColor: c.rule,
    boxShadow: "0 5px 16px #81572016",
  },
  plain: { backgroundColor: "#FFF8E8AB", borderColor: c.rule },
  night: { backgroundColor: c.night, borderColor: c.gold, boxShadow: "0 8px 22px #0F262140" },
  glow: {
    backgroundColor: c.ivory,
    borderColor: c.gold,
    boxShadow: "0 0 0 3px #E8BC7038, 0 6px 18px #8A5A1C26",
  },
  pressed: { transform: [{ scale: 0.985 }], boxShadow: "0 2px 6px #81572016" },
  section: { gap: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  wraps: { flexWrap: "wrap", rowGap: 0 },
  title: { fontSize: 20, lineHeight: 30 },
  fills: { flex: 1 },
  own: { flexBasis: "auto" },
});
