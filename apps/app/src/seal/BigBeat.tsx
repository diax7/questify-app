import { EXPEDITION as c, type EventTerms } from "@questify/shared";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { Animated, Image, StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { Guide } from "#src/art/Guide.tsx";
import { ART, type ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Moment } from "#src/components/Moment.tsx";
import { TextureLayer } from "#src/components/Realm.tsx";
import { completedText, knownIcon } from "#src/event/amount.ts";
import { useEvent, useTerms } from "#src/event/EventContext.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Confetti } from "#src/motion/Confetti.tsx";
import { EndsOnTap } from "#src/motion/EndsOnTap.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { lookAt } from "#src/platform/look-at.ts";
import { sounds } from "#src/platform/sound.ts";
import { BigAmount } from "#src/seal/BigAmount.tsx";
import { SealBar } from "#src/seal/SealBar.tsx";
import { usePayment, type Purse } from "#src/seal/use-payment.ts";

/** A finished stage, the event's last quest, a hidden stage that was found, or everybody's goal. */
export type Scene = "stage" | "event" | "found" | "goal";

type Picture = Readonly<{ first: ArtName; last: ArtName; width: number; height: number }>;
const PICTURES: Readonly<Record<Exclude<Scene, "goal">, Picture>> = {
  stage: { first: "flag-down", last: "flag-up", width: 124, height: 220 },
  event: { first: "gate-closed", last: "gate-open", width: 320, height: 215 },
  found: { first: "flag-down", last: "flag-down", width: 124, height: 220 },
};
const GUIDE = 215;
/** How far the picture rises, and how far its light reaches beyond it. */
const RISE = 24;
const GLOW = 1.7;

/** From 0 to 1 once `on` holds, a little beyond and back, as something with weight comes to stand. */
function useRise(on: boolean): Animated.Value {
  const moves = useReduceMotion() === false;
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on || !moves) {
      value.setValue(on ? 1 : 0);
      return;
    }
    const run = Animated.timing(value, {
      toValue: 1,
      duration: beat.reveal,
      easing: ease.settle,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [on, moves, value]);
  return value;
}

/** The picture of the moment, which changes into its happy end while it rises. */
function Turning({ scene, turned, fit }: Readonly<{ scene: Scene; turned: boolean; fit: number }>) {
  const value = useRise(turned);
  const picture = scene === "goal" ? null : PICTURES[scene];
  const width = (picture?.width ?? GUIDE) * fit;
  const height = (picture?.height ?? GUIDE) * fit;
  const light = Math.max(width, height) * GLOW;
  const place = { start: (width - light) / 2, top: (height - light) / 2 };
  const translateY = value.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] });
  const opacity = value.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const box = { size: width, aspect: width / height };
  return (
    <View aria-hidden style={{ width, height, alignSelf: "center" }}>
      <Animated.View style={[s.light, place, { opacity }]}>
        <Art name="light-lantern" size={light} />
      </Animated.View>
      <Animated.View style={{ transform: [{ translateY }] }}>
        {picture === null ? (
          <Guide pose="cheer" size={width} lively={false} />
        ) : (
          <>
            <Art name={picture.first} {...box} />
            <Animated.View style={[s.light, { opacity }]}>
              <Art name={picture.last} {...box} />
            </Animated.View>
          </>
        )}
      </Animated.View>
    </View>
  );
}

const Night = () => (
  <>
    <TextureLayer name="dusk" />
    <Image
      accessible={false}
      importantForAccessibility="no"
      source={ART["pattern-star"]}
      resizeMode="repeat"
      style={s.stars}
    />
  </>
);

export type BeatProps = Readonly<{
  scene: Scene;
  title: string;
  /** What it paid, in the event's coin. */
  points?: number;
  /** Whose coin and words it is paid in: this event's, unless another of the player's events paid. */
  terms?: EventTerms | undefined;
  /** The line under it. */
  note?: string | undefined;
  /** What the purse shows before and after; null, or left out, where it is not known. */
  purse?: Purse | null;
  /** The way on. */
  footer: ReactNode;
  /** Keep it steady with `useCallback`. */
  onBack: () => void;
  /** What else came with it. */
  children?: ReactNode;
}>;

/** The heading and what it paid, said in one sentence. */
function BeatWords({
  title,
  points,
  terms: given,
  note,
  shown,
  amount,
}: Pick<BeatProps, "title" | "terms" | "note"> &
  Readonly<{ points: number; shown: number; amount: Ref<View> }>) {
  const { t, language } = useI18n();
  const own = useTerms();
  const terms = given ?? own;
  const heading = useRef<View>(null);
  useEffect(() => {
    const timer = setTimeout(() => lookAt(heading.current), beat.wait);
    return () => clearTimeout(timer);
  }, []);
  const paid = points > 0 ? completedText(t, terms, language, points) : "";
  const said = [title, paid, note ?? ""].filter((part) => part !== "").join(". ");
  return (
    <View
      ref={heading}
      accessible
      accessibilityRole="header"
      accessibilityLabel={said}
      tabIndex={-1}
      style={s.words}
    >
      <AppText variant="title" style={s.title}>
        {title}
      </AppText>
      {points > 0 ? (
        <BigAmount points={shown} coin={knownIcon(terms.currency.icon)} ref={amount} />
      ) : null}
      {note === undefined ? null : (
        <AppText variant="label" muted style={s.note}>
          {note}
        </AppText>
      )}
    </View>
  );
}

/** When each part of it plays, with its sound and the buzz of the phone. */
function useBeat(scene: Scene) {
  const calm = useEvent().layout.looks.celebration === "calm";
  const turned = useAfter(true, beat.arrive);
  const thrown = useAfter(true, beat.reveal);
  useEffect(() => {
    if (!turned) return;
    sounds.cue(scene === "found" ? "win" : "level");
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  }, [turned, scene]);
  return { turned, thrown, confetti: thrown && !calm && scene !== "found" };
}

function Playing({
  scene,
  title,
  points = 0,
  terms,
  note,
  purse = null,
  footer,
  onBack,
  children,
}: BeatProps) {
  const { height } = useWindowDimensions();
  const { turned, thrown, confetti } = useBeat(scene);
  const pay = usePayment(thrown, points, purse);
  return (
    <View ref={pay.field} style={s.fill}>
      <Moment
        tone="night"
        backdrop={<Night />}
        bar={<SealBar balance={pay.shown} purse={pay.to} jumps={pay.dropped} />}
        footer={footer}
        onBack={onBack}
      >
        <View style={s.above} />
        <Turning scene={scene} turned={turned} fit={height < 640 ? 0.8 : 1} />
        <Enter when={turned}>
          <BeatWords
            title={title}
            points={points}
            terms={terms}
            note={note}
            shown={purse === null && !thrown ? 0 : points}
            amount={pay.from}
          />
        </Enter>
        {children === undefined ? null : (
          <Enter when={turned} index={1}>
            {children}
          </Enter>
        )}
        <View style={s.below} />
      </Moment>
      {pay.coins}
      <Confetti cue={confetti ? scene : undefined} />
    </View>
  );
}

/**
 * The moment that has the whole screen, at night (FR-407): the flag of a finished stage goes up, the gate opens after the
 * last quest, a hidden stage is found, or everybody reached their goal. It plays by itself, about a second and a half
 * long, and a touch takes it to its end.
 */
export function BigBeat(props: BeatProps) {
  return (
    <EndsOnTap>
      <Playing {...props} />
    </EndsOnTap>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  above: { flexGrow: 1 },
  below: { flexGrow: 1.6 },
  light: { position: "absolute" },
  stars: { ...StyleSheet.absoluteFill, width: "100%", height: "100%", opacity: 0.35 },
  words: { alignItems: "center", gap: 6 },
  title: { fontSize: 28, lineHeight: 40, textAlign: "center", color: c.cream },
  note: { fontSize: 16, lineHeight: 24, textAlign: "center" },
});
