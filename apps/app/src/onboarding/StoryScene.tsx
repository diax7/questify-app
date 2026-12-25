import { EXPEDITION as c, type IntroCardKey } from "@questify/shared";
import { useEffect, type ComponentType, type ReactNode } from "react";
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { Guide } from "#src/art/Guide.tsx";
import { CURRENCY_ART, IDEA_ART, questArt } from "#src/art/meaning.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { useFlight } from "#src/motion/Flight.tsx";
import { Stamp } from "#src/motion/Stamp.tsx";
import { beat } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import { useGlide } from "#src/onboarding/use-glide.ts";

type SceneProps = Readonly<{
  height: number;
  /** The widest it may get. */
  reach: number;
  /** How far over its middle the lantern in the gate hangs, at the end of the road. */
  far: number;
}>;

/** One thing of a picture, which comes when it has its turn. */
function Turn({
  after,
  rise = 16,
  from = 0.8,
  style,
  children,
}: Readonly<{
  after: number;
  rise?: number;
  from?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}>) {
  return (
    <Enter when={useAfter(true, after)} rise={rise} from={from} style={style}>
      {children}
    </Enter>
  );
}

/** The light that comes out of something as it opens. */
const Shine = ({ after, size }: Readonly<{ after: number; size: number }>) => (
  <Turn after={after} rise={0} from={0.5} style={s.behind}>
    <Art name="light-lantern" size={size} />
  </Turn>
);

/** Width over height of the chest. */
const CHEST = 640 / 623;

/** How small the invitation is in the gate, as a share of its size here. */
const FAR = 0.1;

/** Join an event: its invitation comes out of the light in the gate and down the road to the person. */
function Invitation({ height, far }: SceneProps) {
  const size = Math.round(height * 0.74);
  const near = useGlide(1, beat.fly, 0);
  const between = (from: number, to: number) =>
    near.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  return (
    <Animated.View
      style={{
        opacity: near.interpolate({
          inputRange: [0, 0.12],
          outputRange: [0, 1],
          extrapolate: "clamp",
        }),
        transform: [
          { translateY: between(-far, 0) },
          { scale: between(FAR, 1) },
          { rotate: near.interpolate({ inputRange: [0, 1], outputRange: ["-50deg", "0deg"] }) },
        ],
      }}
    >
      <Shine after={0} size={size * 1.8} />
      <Art name={IDEA_ART.invitation} size={size} />
    </Animated.View>
  );
}

/** The last one is the quest whose seal has the lantern. */
const QUESTS = ["scan_qr", "quiz", "enter_code"] as const;
const SEAL = questArt("enter_code").seal;

/** Complete quests: three of them come along the road, and the last one gets its seal. */
function Quests({ height, reach }: SceneProps) {
  const size = Math.round(Math.min(reach / 3.3, height * 0.42));
  const done = useAfter(true, beat.reveal + beat.arrive);
  return (
    <View style={[s.row, { gap: size * 0.12 }]}>
      {QUESTS.map((type, index) => (
        <Turn
          key={type}
          after={index * beat.wait}
          rise={40}
          style={{ marginTop: index === 1 ? size * 0.9 : 0 }}
        >
          <Art name={questArt(type).icon} size={size} />
          {type === "enter_code" && done ? (
            <View style={[s.over, s.centre]}>
              <Stamp quiet size={size * 1.16} ring={c.gold}>
                <Art name={SEAL} size={size * 1.16} />
              </Stamp>
            </View>
          ) : null}
        </Turn>
      ))}
    </View>
  );
}

const PODIUM = 288 / 178;
/** Enough points for a handful of coins; no number is shown, nothing was earned. */
const HANDFUL = 100;

/** Earn points and climb the ranking: coins fly onto the podium, and the fennec stands on it with the crown. */
function Podium({ height, reach }: SceneProps) {
  const width = Math.min(reach, Math.round(height * 0.46 * PODIUM));
  const { field, from, to, layer, launch } = useFlight(CURRENCY_ART.coin);
  const thrown = useAfter(true, beat.arrive);
  const crowned = useAfter(thrown, beat.fly);
  useEffect(() => {
    if (thrown) launch(HANDFUL);
  }, [thrown, launch]);
  return (
    <View ref={field} collapsable={false} style={[s.centre, s.low, { height, width: reach }]}>
      <View ref={from} collapsable={false} style={s.corner} />
      <Enter when={crowned} rise={30} from={0.7} style={{ marginBottom: -height * 0.05 }}>
        <Guide pose="crown" size={Math.round(height * 0.58)} />
      </Enter>
      <Turn after={0}>
        <Art name={IDEA_ART.ranking} size={width} aspect={PODIUM} />
        <View ref={to} collapsable={false} style={[s.step, { start: width / 2 }]} />
      </Turn>
      {layer}
    </View>
  );
}

const PRIZES = ["reward-coffee", "reward-pin", "reward-tour"] as const;

/** Win prizes: the chest opens, and three of them rise out of its light, clear of the title over them. */
function Prizes({ height, reach }: SceneProps) {
  const width = Math.round(Math.min(reach * 0.6, height * 0.58));
  const size = Math.round(Math.min(reach / 3.6, height * 0.32));
  return (
    <View style={[s.centre, s.low, { height, width: reach }]}>
      <Shine after={beat.reveal} size={width * 1.9} />
      <View style={[s.row, { gap: size * 0.12 }]}>
        {PRIZES.map((name, index) => (
          <Turn
            key={name}
            after={beat.reveal + beat.press + index * beat.press}
            rise={height * 0.4}
            from={0.4}
            style={{ marginTop: index === 1 ? 0 : size * 0.24 }}
          >
            <Art name={name} size={size} />
          </Turn>
        ))}
      </View>
      <Turn after={0}>
        <Art name="treasure-closed" size={width} aspect={CHEST} />
        <Turn after={beat.reveal} rise={0} from={1} style={s.over}>
          <Art name="treasure-open" size={width} aspect={CHEST} />
        </Turn>
      </Turn>
    </View>
  );
}

const SCENES: Readonly<Record<IntroCardKey, ComponentType<SceneProps>>> = {
  join: Invitation,
  quests: Quests,
  points: Podium,
  prizes: Prizes,
};

/** The picture of a card (ADR-844): it plays once and then stands still. Decorative, the title says the same. */
export function StoryScene({ card, ...size }: SceneProps & Readonly<{ card: IntroCardKey }>) {
  const Scene = SCENES[card];
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[s.centre, { height: size.height }]}
    >
      <Scene {...size} />
    </View>
  );
}

const fill = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

const s = StyleSheet.create({
  centre: { alignItems: "center", justifyContent: "center" },
  low: { justifyContent: "flex-end" },
  over: fill,
  behind: { ...fill, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "flex-start", justifyContent: "center" },
  corner: { position: "absolute", bottom: 0, start: 12, width: 2, height: 2 },
  step: { position: "absolute", top: 0, width: 2, height: 2 },
});
