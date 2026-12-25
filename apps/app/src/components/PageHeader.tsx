import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { useTone } from "#src/components/Tone.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** Where Back leads when the screen was opened directly, from a link or a push. */
export type BackTo =
  | true
  | "/"
  | "/home"
  | "/explore"
  | "/journey"
  | "/profile"
  | "/help"
  | "/event-history"
  | `/settings/${string}`
  | `/event/${string}`
  | `/operator/${string}`;

/** A screen that holds several steps says itself what Back does. */
export type Back = BackTo | (() => void);

/** What Back does, for a page whose only way on is the way it was reached. */
export function goBack(to: Back = true): void {
  if (typeof to === "function") to();
  else if (router.canGoBack()) router.back();
  else router.replace(to === true ? "/" : to);
}

/** The way back, at the start of the line in either language. */
export function BackControl({ to = true }: Readonly<{ to?: Back }>) {
  const { t, rtl } = useI18n();
  return (
    <RoundButton
      icon={rtl ? "chevron-forward" : "chevron-back"}
      label={t("common.back")}
      onPress={() => goBack(to)}
    />
  );
}

type Size = Readonly<{
  /** A first-level screen, which has no Back. */
  large?: boolean;
  /** Over a picture: smaller, so its tools have room. */
  fine?: boolean;
  /** Something stands on either side of it: large letters grow less here, or a small phone would cut a word in two. */
  between?: boolean;
}>;

/** A title that is one of several: a tap opens the others. `label` says so aloud, such as "Change station". */
export type Pick = Readonly<{ label: string; open: () => void }>;

function Chosen({ title, pick, ...size }: Size & Readonly<{ title: string; pick: Pick }>) {
  const night = useTone() === "night";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={pick.label}
      hitSlop={4}
      onPress={pick.open}
      style={({ pressed }) => [s.pick, pressed && s.pressed]}
    >
      <Heading title={title} {...size} />
      <Ionicons name="chevron-down" size={20} color={night ? c.gold : c.leather} aria-hidden />
    </Pressable>
  );
}

function Heading({
  title,
  large = false,
  fine = false,
  between = false,
}: Size & Readonly<{ title: string }>) {
  return (
    <AppText
      accessibilityRole="header"
      variant="display"
      numberOfLines={2}
      maxFontSizeMultiplier={between ? 1.2 : 1.5}
      style={[s.heading, large && s.large, fine && s.fine]}
    >
      {title}
    </AppText>
  );
}

/**
 * The one header of the app (ADR-844): Back, the title, and what this screen lets you do. It has the same height with or
 * without Back, so moving between screens never shifts the page. `Screen`, `EventScreen` and `CameraPage` draw it.
 */
export function PageHeader({
  title = "",
  back,
  action,
  pick,
  ...looks
}: Omit<Size, "between"> &
  Readonly<{
    title?: string | undefined;
    back?: Back | undefined;
    action?: ReactNode;
    pick?: Pick | undefined;
  }>) {
  const size = { ...looks, between: back !== undefined && action !== undefined };
  return (
    <View style={s.bar}>
      {back === undefined ? null : <BackControl to={back} />}
      <View style={s.title}>
        {title === "" ? null : pick === undefined ? (
          <Heading title={title} {...size} />
        ) : (
          <Chosen title={title} pick={pick} {...size} />
        )}
      </View>
      {action === undefined ? null : <View style={s.action}>{action}</View>}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 },
  title: { flex: 1, justifyContent: "center" },
  pick: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    minHeight: 48,
    // The sign beside the title keeps its place when the title is long.
    paddingEnd: 26,
  },
  pressed: { opacity: 0.7 },
  heading: { fontSize: 24, lineHeight: 34, letterSpacing: -0.3 },
  large: { fontSize: 30, lineHeight: 42, letterSpacing: -0.35 },
  fine: { fontSize: 19, lineHeight: 27, letterSpacing: 0 },
  action: { flexDirection: "row", alignItems: "center", gap: 8 },
});
