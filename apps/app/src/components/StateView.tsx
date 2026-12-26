import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { createContext, useContext, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { Guide, type Pose } from "#src/art/Guide.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { useSaysLost } from "#src/components/SignalStrip.tsx";
import { useTone } from "#src/components/Tone.tsx";
import { useRetry } from "#src/components/use-retry.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";

export type StateAction = Readonly<{
  label: string;
  onPress: () => void;
  busy?: boolean;
  /** Light on a dark page, and higher: for a thumb in a hurry. */
  kind?: "quiet";
  tall?: 56;
}>;

type Props = Readonly<{
  /** The fennec's pose, a picture of the thing that is missing, or a plain sign for people at work. */
  pose?: Pose | undefined;
  art?: ArtName | undefined;
  icon?: LineIcon | undefined;
  title: string;
  /** A fact the person needs, such as when something opens. Never an explanation (ADR-370). */
  fact?: string | undefined;
  /** What the button came to, `times` over: read out at once, and anew after every press. */
  answer?: Readonly<{ text: string; times: number }> | undefined;
  action?: StateAction | undefined;
  second?: StateAction | undefined;
  /** `page` fills a screen; `section` sits inside one. */
  size?: "page" | "section";
  /** For something that went wrong: read out at once. */
  alert?: boolean;
}>;

function Picture({
  pose,
  art,
  icon,
  size,
}: Pick<Props, "pose" | "art" | "icon"> & Readonly<{ size: number }>) {
  const night = useTone() === "night";
  if (icon !== undefined)
    return (
      <Ionicons
        name={icon}
        size={size > 104 ? 72 : 56}
        color={night ? c.cream : c.ink}
        aria-hidden
      />
    );
  if (pose !== undefined) return <Guide pose={pose} size={size} />;
  return art === undefined ? null : <Art name={art} size={Math.round(size * 0.72)} />;
}

function Actions({ action, second }: Pick<Props, "action" | "second">) {
  if (action === undefined && second === undefined) return null;
  return (
    <View style={s.actions}>
      {action === undefined ? null : <Button {...action} />}
      {second === undefined ? null : <Button kind="quiet" {...second} />}
    </View>
  );
}

function Answer({ answer }: Pick<Props, "answer">) {
  if (answer === undefined || answer.times === 0) return null;
  return (
    <Enter key={answer.times}>
      <AppText muted accessibilityRole="alert" style={s.centre}>
        {answer.text}
      </AppText>
    </Enter>
  );
}

/**
 * Every state that is not the content: nothing here yet, closed, waiting, gone, failed. A picture, a short title and
 * at most two actions, the same on every screen (ADR-844).
 */
export function StateView({
  pose,
  art,
  icon,
  title,
  fact,
  answer,
  action,
  second,
  size = "page",
  alert = false,
}: Props) {
  const { height } = useWindowDimensions();
  const page = size === "page";
  return (
    <Enter style={[s.state, page && s.page]}>
      <Picture
        pose={pose}
        art={art}
        icon={icon}
        size={page ? Math.round(Math.max(120, Math.min(210, height * 0.25))) : 104}
      />
      <View style={s.words}>
        <AppText
          variant="title"
          accessibilityRole={alert ? "alert" : "header"}
          style={[s.centre, !page && s.small]}
        >
          {title}
        </AppText>
        {fact === undefined ? null : (
          <AppText muted style={s.centre}>
            {fact}
          </AppText>
        )}
        <Answer answer={answer} />
      </View>
      <Actions action={action} second={second} />
    </Enter>
  );
}

const Working = createContext(false);

/**
 * Around the pages of people at work (operator mode). A lost connection has one plain sign there, read in passing, and
 * its button is light on a dark page; the fennec is for the players.
 */
export function AtWork({ children }: Readonly<{ children: ReactNode }>) {
  return <Working.Provider value>{children}</Working.Provider>;
}

/** How "No connection" looks here: its picture, and its button. */
function useLook(lost: boolean) {
  const night = useTone() === "night";
  if (!useContext(Working) || !lost)
    return { picture: { pose: lost ? "offline" : "lost" } as const, button: {} };
  const button = night ? ({ kind: "quiet", tall: 56 } as const) : {};
  return { picture: { icon: "cloud-offline" } as const, button };
}

/** A read that can be made again. The button waits for a promise by itself; anything else says when it is `busy`. */
type Again =
  | Readonly<{ onRetry: () => Promise<unknown>; busy?: boolean }>
  | Readonly<{ onRetry: () => void; busy: boolean }>;

/**
 * A read that did not work and left nothing to show. It says "No connection" when that is the reason, and tries again
 * by itself as soon as the connection is back.
 */
export function Failed({
  onRetry,
  busy = false,
  size = "page",
  second,
}: Again & Pick<Props, "size" | "second">) {
  const { t } = useI18n();
  const { lost, waits, retry } = useRetry(onRetry, busy);
  const { picture, button } = useLook(lost);
  useSaysLost(lost && size === "page");
  return (
    <StateView
      alert
      size={size}
      {...picture}
      title={t(lost ? "state.offline" : "state.failed")}
      action={{ ...button, label: t("common.retry"), onPress: () => void retry(), busy: waits }}
      second={second}
    />
  );
}

const s = StyleSheet.create({
  state: {
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    paddingVertical: 18,
    paddingHorizontal: 12,
  },
  page: { flexGrow: 1, minHeight: 320, paddingBottom: 48 },
  words: { gap: 4, maxWidth: 320 },
  centre: { textAlign: "center" },
  small: { fontSize: 18, lineHeight: 28 },
  actions: { width: "100%", maxWidth: 300, gap: 10 },
});
