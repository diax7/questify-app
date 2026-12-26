import Ionicons from "@expo/vector-icons/Ionicons";
import { sounds } from "#src/platform/sound.ts";
import { EXPEDITION as c, type LocalizedText, type Theme } from "@questify/shared";
import type { ReactNode, Ref } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
} from "react-native";
import { ART } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { SpinningCoin } from "#src/components/motion.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { OnTone, useTone } from "#src/components/Tone.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useTheme, useThemedStyles } from "#src/theme/theme.tsx";

type Kind = "primary" | "quiet" | "text" | "danger";

type ButtonProps = Readonly<{
  label: string;
  onPress: () => void;
  kind?: Kind;
  disabled?: boolean;
  /** For one of a set of choices: whether it is the one chosen. */
  selected?: boolean;
  busy?: boolean;
  /** Higher than the usual button, with larger words: for a thumb in a hurry, as at the prize desk. */
  tall?: 56 | 64 | 72;
  /** A line icon before the words, in their colour. */
  icon?: LineIcon | undefined;
  /** With `text`: in quiet ink, for what a person rarely wants, such as cancelling. */
  muted?: boolean;
  /** With `text`: in full ink, where it stands on a picture and green would not be read. */
  strong?: boolean | undefined;
  /** Draws what stands after the words, in their style, such as a price with its coin, which says its currency itself. */
  after?: ((words: StyleProp<TextStyle>) => ReactNode) | undefined;
  /** What a screen reader says when the visible label is not enough, such as one "Get" among many. */
  accessibilityLabel?: string;
}>;

/** Immediate physical feedback. Pending actions keep their accessible name and block repeat taps. */
export function Button({
  label,
  onPress,
  kind = "primary",
  disabled = false,
  selected,
  accessibilityLabel,
  busy = false,
  tall,
  icon,
  muted = false,
  strong,
  after,
}: ButtonProps) {
  const styles = useThemedStyles(makeStyles);
  const inactive = disabled || busy;
  const dim = disabled && !busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{
        disabled: inactive,
        busy,
        ...(selected === undefined ? {} : { selected }),
      }}
      disabled={inactive}
      onPress={() => {
        sounds.cue("tap");
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        styles[kind],
        tall !== undefined && { minHeight: tall },
        selected && styles.selected,
        pressed && styles.pressed,
        dim && kind !== "text" && styles.disabled,
      ]}
    >
      <ButtonFace
        kind={kind}
        label={label}
        disabled={disabled}
        busy={busy}
        large={tall !== undefined}
        icon={icon}
        muted={muted}
        strong={strong}
        after={after}
      />
    </Pressable>
  );
}

function Sign({
  icon,
  words,
}: Pick<ButtonProps, "icon"> & Readonly<{ words: StyleProp<TextStyle> }>) {
  if (icon === undefined) return null;
  const ink = StyleSheet.flatten(words)?.color;
  return <Ionicons name={icon} size={20} color={ink} aria-hidden />;
}

/** The colour of a button's words. Its own surface decides; a text button has none, so there the page does. */
function wordsOf(
  styles: Styles,
  {
    kind,
    night,
    dim,
    muted,
    strong,
  }: Readonly<Record<"night" | "dim" | "muted", boolean> & Pick<ButtonProps, "strong">> &
    Readonly<{ kind: Kind }>,
) {
  if (kind === "text" && night)
    return [styles.onNight, muted && styles.quietOnNight, dim && styles.faint];
  const words = {
    primary: styles.primaryText,
    quiet: styles.quietText,
    danger: styles.caution,
    text: styles.textOnly,
  }[kind];
  return [words, strong && styles.quietText, muted && styles.quietInk, dim && styles.muted];
}

function ButtonFace({
  kind,
  label,
  disabled,
  busy,
  large,
  icon,
  muted,
  strong,
  after,
}: Required<Pick<ButtonProps, "kind" | "label" | "disabled" | "busy" | "muted">> &
  Pick<ButtonProps, "icon" | "strong" | "after"> &
  Readonly<{ large: boolean }>) {
  const styles = useThemedStyles(makeStyles);
  const night = useTone() === "night";
  const dim = disabled && !busy;
  const words = [
    styles.buttonText,
    ...wordsOf(styles, { kind, night, dim, muted, strong }),
    large && styles.largeText,
  ];
  return (
    <>
      {kind === "primary" && (!disabled || busy) ? (
        <View style={styles.face} pointerEvents="none">
          <Image
            accessible={false}
            importantForAccessibility="no"
            source={ART["paper-polish"]}
            style={styles.skin}
            resizeMode="stretch"
          />
          <View style={styles.rim} />
        </View>
      ) : null}
      {busy ? <SpinningCoin size={22} /> : <Sign icon={icon} words={words} />}
      <AppText variant="label" style={words}>
        {label}
      </AppText>
      {after?.(words)}
    </>
  );
}

type FieldProps = TextInputProps &
  Readonly<{ label: string; info?: string; ref?: Ref<TextInput> | undefined }>;

/**
 * A labelled text field; the label is the field's accessible name. Values like phones and codes stay left to right.
 * `info` puts an info button beside the label (ADR-370).
 */
export function Field({ label, info, style, ...input }: FieldProps) {
  const styles = useThemedStyles(makeStyles);
  const { theme, text } = useTheme();
  return (
    <View style={styles.field}>
      {info === undefined ? (
        <AppText variant="label">{label}</AppText>
      ) : (
        <InfoTip info={info} subject={label}>
          <AppText variant="label">{label}</AppText>
        </InfoTip>
      )}
      <TextInput
        maxFontSizeMultiplier={2}
        accessibilityLabel={label}
        placeholderTextColor={theme.colors.textMuted}
        style={[styles.input, { fontFamily: text.body.fontFamily }, style]}
        {...input}
      />
    </View>
  );
}

/** What went wrong, in words this screen has chosen itself. `line` is for a few of them: as high as a button, centred. */
export function Alarm({ text, line = false }: Readonly<{ text: string; line?: boolean }>) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View accessibilityRole="alert" style={[styles.problem, line && styles.oneLine]}>
      <OnTone tone="paper">
        <AppText style={line && styles.centred}>{text}</AppText>
      </OnTone>
    </View>
  );
}

/** A problem the API or the app reports, in the screen's language (every API error carries both). */
export function Problem({ problem }: Readonly<{ problem: LocalizedText | null | undefined }>) {
  const { language } = useI18n();
  return problem === null || problem === undefined ? null : <Alarm text={problem[language]} />;
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (theme: Theme) => ({
  skin: { width: "100%" as const, height: "100%" as const },
  face: {
    position: "absolute" as const,
    inset: 0,
    borderRadius: theme.radius.md - 1,
    overflow: "hidden" as const,
  },
  rim: {
    position: "absolute" as const,
    top: 3,
    left: 3,
    bottom: 3,
    right: 3,
    borderRadius: theme.radius.md - 4,
    borderColor: "#FFF1BE61",
    borderWidth: 1,
  },
  button: {
    flexDirection: "row" as const,
    gap: 8,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    minHeight: c.target,
    minWidth: c.target,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: theme.radius.md,
    borderWidth: 1,
  },
  text: { borderWidth: 0, paddingHorizontal: 6 },
  textOnly: { color: theme.colors.focus, fontSize: 14 },
  onNight: { color: c.gleam, fontSize: 14 },
  quietInk: { color: theme.colors.textMuted },
  quietOnNight: { color: c.sand },
  faint: { opacity: 0.6 },
  primary: {
    backgroundColor: theme.colors.primaryAction,
    borderColor: theme.colors.primaryAction,
    boxShadow: "0 3px 0 " + c.actionShadow + ",0 6px 10px #38261222",
    marginBottom: 3,
  },
  danger: { backgroundColor: c.error, borderColor: c.error },
  caution: { color: c.cream },
  quiet: {
    backgroundColor: theme.colors.surface,
    borderColor: c.edge,
    boxShadow: "0 1px 1px #70451C22",
  },
  buttonText: { flexShrink: 1, fontSize: 15, lineHeight: 22, textAlign: "center" as const },
  largeText: { fontSize: 19, lineHeight: 28 },
  quietText: { color: theme.colors.text },
  primaryText: { color: theme.colors.onPrimaryAction, fontSize: 16 },
  pressed: { transform: [{ translateY: 2 }, { scale: 0.977 }], boxShadow: "0 1px 0 #45311F35" },
  selected: { borderColor: theme.colors.focus, boxShadow: "inset 0 0 0 1px " + theme.colors.focus },
  disabled: { backgroundColor: c.disabled, borderColor: theme.colors.border, boxShadow: "none" },
  muted: { color: c.shade },
  field: { gap: theme.spacing.sm },
  input: {
    minHeight: 48,
    fontSize: 16,
    borderWidth: 1,
    borderColor: c.edge,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    color: theme.colors.text,
    backgroundColor: theme.colors.surface,
  },
  problem: {
    borderWidth: 1,
    borderColor: theme.colors.hot,
    backgroundColor: theme.colors.dangerSurface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
  },
  oneLine: { minHeight: c.target, justifyContent: "center" as const, paddingVertical: 9 },
  centred: { textAlign: "center" as const },
});
