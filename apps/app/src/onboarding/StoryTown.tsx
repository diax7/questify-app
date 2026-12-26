import {
  Animated,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageStyle,
  type StyleProp,
} from "react-native";
import { Art } from "#src/art/Art.tsx";
import { ART } from "#src/art/registry.ts";
import { Town } from "#src/event/Town.tsx";
import { heightOf } from "#src/event/stage.ts";
import type { Light } from "#src/event/town-light.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { beat } from "#src/motion/timing.ts";
import { turningPoint } from "#src/motion/turning-point.ts";
import { FIRST_LANTERN, LARGEST, type StoryStage } from "#src/onboarding/story-stage.ts";
import { useGlide } from "#src/onboarding/use-glide.ts";

/** The lantern of the splash screen, where it stood there. With the first card it goes to hang on a post of the road. */
function FirstLantern({ hop, hangs }: Pick<StoryStage, "hop"> & Readonly<{ hangs: boolean }>) {
  const way = useGlide(hangs ? 1 : 0, beat.fly);
  const along = (from: number, to: number) =>
    way.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  return (
    <View style={s.middle}>
      <Animated.View
        style={{
          opacity: way.interpolate({ inputRange: [0, 0.82, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateX: along(0, hop.x) },
            { translateY: along(0, hop.y) },
            { scale: along(1, hop.scale) },
          ],
        }}
      >
        <Art name="mark-lantern" size={FIRST_LANTERN} />
      </Animated.View>
    </View>
  );
}

/** The air around the picture in a large window. */
const AROUND = 18;

/** How dark the night behind a title is: 4.5:1 for light letters also where a lamp of the road shines behind their ends. */
const BAND = 0.8;
/** How far it reaches past the title's lines: over them it ends before the gate, under them it fades out down the road. */
const REACH = { up: 40, down: 104 };

/**
 * Night where words stand on the picture: at its top and its bottom, and behind the titles, whose ends cross the lamps
 * of the road. It falls with the night of the town and is there before the first title comes. The moon still shines
 * through.
 */
function Shades({ shown, stage }: Readonly<{ shown: boolean; stage: StoryStage }>) {
  const edges = useGlide(shown ? 1 : 0, beat.reveal);
  const falls = useGlide(shown ? 1 : 0, beat.turn);
  const { fontScale } = useWindowDimensions();
  const half = Math.round((stage.lines * Math.min(LARGEST, Math.max(1, fontScale))) / 2);
  const middle = stage.words - (stage.frame.framed ? AROUND : 0) + half;
  const [over, under] = [half + REACH.up, half + REACH.down];
  return (
    <>
      <Shade value={edges} most={0.55} style={s.above} />
      <Shade value={falls} most={BAND} style={[s.band, { top: middle - over, height: over }]} />
      <Shade value={falls} most={BAND} style={[s.band, s.turned, { top: middle, height: under }]} />
      <Shade value={edges} most={0.94} style={s.below} />
    </>
  );
}

const Shade = ({
  value,
  most,
  style,
}: Readonly<{ value: Animated.Value; most: number; style: StyleProp<ImageStyle> }>) => (
  <Animated.Image
    accessible={false}
    importantForAccessibility="no"
    fadeDuration={0}
    source={ART["night-fade"]}
    resizeMode="stretch"
    style={[style, { opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0, most] }) }]}
  />
);

/** Where the moon hangs in the painting, and the room its light takes, as shares of it. */
const MOON = { x: 0.888, y: 0.024, room: 0.15 };

/** Puts the moon out, once the sky around it is dark. */
function MoonShade({ stage, moon }: Readonly<{ stage: StoryStage; moon: boolean }>) {
  const closes = useGlide(moon ? 0 : 1, beat.dusk);
  const { width, top } = stage.town;
  const size = MOON.room * width;
  return (
    <Animated.Image
      accessible={false}
      importantForAccessibility="no"
      fadeDuration={0}
      source={ART["light-out"]}
      style={{
        position: "absolute",
        width: size,
        height: size,
        left: (stage.frame.width - width) / 2 + MOON.x * width - size / 2,
        top: top + MOON.y * heightOf("tall", width) - size / 2,
        opacity: closes.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, 1] }),
      }}
    />
  );
}

/** How much nearer the gate comes with each card. */
const STEP = 0.03;

/**
 * The one place of the first minute (ADR-844): the town, from the splash to the last card. It appears around the lantern
 * the app starts with, night falls, its lanterns catch light one by one, and with every card a person is a step nearer to
 * the gate. Decorative.
 */
export function StoryTown({
  stage,
  light,
  from,
  words,
  step,
  lantern,
  mirrored,
  moon,
}: Readonly<{
  stage: StoryStage;
  light: Light;
  /** The light it appears in, where nothing led up to the night. */
  from: Light | undefined;
  /** Whether light words stand on it, or are about to. */
  words: boolean;
  /** The card that shows, from 1; 0 before them. */
  step: number;
  /** The lantern of the splash screen: it stands there, or hangs in the town. `none` where no splash came before. */
  lantern: "stands" | "hangs" | "none";
  mirrored: boolean;
  /** Whether the moon shines. */
  moon: boolean;
}>) {
  const { frame, gate, town, hop } = stage;
  const side = mirrored ? -1 : 1;
  const shown = useGlide(1, beat.reveal, 0);
  const near = useGlide(step, beat.turn);
  return (
    <Directed
      direction="ltr"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={s.window}
    >
      <Animated.View
        style={[s.frame, { width: frame.width, opacity: shown }, frame.framed && s.framed]}
      >
        <Animated.View
          style={{
            alignItems: "center",
            transformOrigin: turningPoint(gate.x, gate.y),
            transform: [
              { scale: near.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + STEP] }) },
              { scaleX: side },
            ],
          }}
        >
          <Town eventId="arrival" stage={town} light={light} from={from} />
          <MoonShade stage={stage} moon={moon} />
        </Animated.View>
        <Shades shown={words} stage={stage} />
      </Animated.View>
      {lantern === "none" ? null : (
        <FirstLantern hop={{ ...hop, x: hop.x * side }} hangs={lantern === "hangs"} />
      )}
    </Directed>
  );
}

const fill = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

const s = StyleSheet.create({
  window: { ...fill, alignItems: "center", overflow: "hidden" },
  frame: { flex: 1, overflow: "hidden" },
  framed: { borderRadius: 28, marginVertical: AROUND },
  middle: { ...fill, alignItems: "center", justifyContent: "center" },
  above: {
    position: "absolute",
    top: 0,
    width: "100%",
    height: 150,
    transform: [{ scaleY: -1 }],
  },
  band: { position: "absolute", width: "100%" },
  turned: { transform: [{ scaleY: -1 }] },
  below: { position: "absolute", bottom: 0, width: "100%", height: 236 },
});
