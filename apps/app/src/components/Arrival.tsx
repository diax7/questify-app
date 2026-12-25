import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useState, type ReactNode } from "react";
import { Animated, KeyboardAvoidingView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ART } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { PageBody, useBottomEdge, useBring } from "#src/components/PageBody.tsx";
import { BackControl, type Back } from "#src/components/PageHeader.tsx";
import { TextureLayer } from "#src/components/Realm.tsx";
import { SignalFrame, SignalStrip } from "#src/components/SignalStrip.tsx";
import { StepLights } from "#src/components/StepLights.tsx";
import { TOP_LINE, titleFrom, type SceneRoom } from "#src/components/arrival-room.ts";
import { useFieldInView } from "#src/components/use-field-in-view.ts";
import { usePresence } from "#src/motion/use-presence.ts";
import { useKeyboard } from "#src/platform/use-typing.ts";

type Scene = Readonly<{
  /** From `useSceneRoom`, which also gives the picture its size. */
  room: SceneRoom;
  picture: ReactNode;
  /** Makes room for the words, such as while a person types. */
  folded?: boolean;
  /** It stands on the page's own paper, without a ground of its own: no light falls from it. */
  bare?: boolean;
  /** Where a person is on the way in, from 1: a lantern for each step hangs before the picture. */
  steps?: Readonly<{ at: number; of: number }> | undefined;
}>;

type TopProps = Readonly<{
  /** Left out where there is no way back: the first screen, a question that must be answered. */
  back?: Back | false | undefined;
  /** What stands at the end of the top line, such as the purse. */
  end?: ReactNode;
}>;

type ArrivalProps = TopProps &
  Readonly<{
    children?: ReactNode;
    /** The step's own title. Left out where the page shows it in its own way. */
    title?: string | undefined;
    /** The picture the page begins with, to the edges of the window; in a wide window it stands beside the page. */
    scene?: Scene | undefined;
    /** The step's answer, always in reach. */
    footer?: ReactNode;
  }>;

/** Back and the purse. Over a picture the line floats, and the page passes under it. */
function TopLine({ back, end, floats }: TopProps & Readonly<{ floats: boolean }>) {
  const { top } = useSafeAreaInsets();
  const leads = back !== undefined && back !== false;
  return (
    <View
      pointerEvents="box-none"
      style={[s.top, { height: top + TOP_LINE, paddingTop: top }, floats && s.floats]}
    >
      <View style={s.side}>{leads ? <BackControl to={back} /> : null}</View>
      <View style={[s.side, s.last]}>{end}</View>
    </View>
  );
}

/** The picture at the top of the page. Folded it leaves only the room for what floats there. Its light falls on the paper. */
function Scenery({ room, picture, folded = false, bare = false, steps }: Scene) {
  const { drawn, value } = usePresence(!folded);
  const height = value.interpolate({ inputRange: [0, 1], outputRange: [room.folded, room.height] });
  return (
    <Animated.View style={[s.scene, { height }]}>
      {drawn ? (
        <>
          <View style={s.frame}>
            <Animated.View style={[s.picture, { opacity: value }]}>{picture}</Animated.View>
          </View>
          {bare ? null : (
            <Animated.Image
              accessible={false}
              importantForAccessibility="no"
              source={ART["paper-fade"]}
              resizeMode="stretch"
              fadeDuration={0}
              style={[s.light, { opacity: value }]}
            />
          )}
        </>
      ) : null}
      {steps === undefined ? null : <StepLights {...steps} room={room} open={value} />}
    </Animated.View>
  );
}

/** The picture beside the page, as high as the window. It never folds. */
function Aside({ room, picture, steps }: Scene) {
  const [open] = useState(() => new Animated.Value(1));
  return (
    <View style={{ width: room.width }}>
      {picture}
      {steps === undefined ? null : <StepLights {...steps} room={room} open={open} />}
    </View>
  );
}

/**
 * Beside a picture: a step's title in its steady place, a card with a title of its own in the middle. Under one: the words
 * of a card follow it, those of a step stand in the middle of the room that is left, also over the keyboard.
 */
const standing = (scene: Scene | undefined, title: string | undefined) => {
  if (scene?.room.wide !== true) return scene?.steps === undefined ? undefined : s.middle;
  return title === undefined ? s.middle : { paddingTop: titleFrom(scene.room) };
};

/** The words of the step under its title. */
function Words({
  title,
  scene,
  children,
}: Readonly<{ title: string | undefined; scene: Scene | undefined; children: ReactNode }>) {
  const bring = useBring();
  // Another title is another step, and a step begins at its top.
  useEffect(() => bring(null), [title, bring]);
  useFieldInView();
  return (
    <View style={[s.words, standing(scene, title)]}>
      <View style={s.signal}>
        <SignalStrip below={GAP} />
      </View>
      {title === undefined ? null : (
        <AppText
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          variant="display"
          maxFontSizeMultiplier={1.5}
          style={s.title}
        >
          {title}
        </AppText>
      )}
      {children}
    </View>
  );
}

/** The paper, the phone's edges and the room for the keyboard. In a wide window the picture stands beside the page. */
function Frame({ beside, children }: Readonly<{ beside: Scene | undefined; children: ReactNode }>) {
  return (
    <View style={s.page}>
      <TextureLayer name="paper" />
      <KeyboardAvoidingView behavior="padding" style={[s.fill, beside && s.beside]}>
        <SignalFrame>
          {beside ? <Aside {...beside} /> : null}
          <View style={s.fill}>{children}</View>
        </SignalFrame>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Where the picture stands: beside the page in a wide window, else above it. */
const placed = (scene: Scene | undefined) =>
  scene?.room.wide === true
    ? { beside: scene, above: undefined }
    : { beside: undefined, above: scene };

/** The line at the top covers this much of the page, as soon as the picture has passed under it. */
const coveredBy = ({ room, folded = false }: Scene, height: number) => ({
  height,
  from: folded ? 4 : room.height - height,
});

/**
 * One step on the way in (ADR-844): sign-in, an invitation, new terms. It draws the paper, the line at the top, the
 * phone's edges and the room for the keyboard, like `Screen`; `footer` keeps the step's answer in reach.
 */
export function Arrival({ children, title, scene, footer, ...line }: ArrivalProps) {
  const edge = useBottomEdge();
  const keyboard = useKeyboard();
  const covers = useSafeAreaInsets().top + TOP_LINE;
  const { beside, above } = placed(scene);
  const top = <TopLine {...line} floats={above !== undefined} />;
  return (
    <Frame beside={beside}>
      {above ? null : top}
      <View style={s.body}>
        <PageBody
          scroll
          sides={SIDE}
          edge={keyboard ? 0 : edge}
          under={above && coveredBy(above, covers)}
          footer={footer ? <View style={s.answer}>{footer}</View> : undefined}
        >
          {above ? <Scenery {...above} /> : null}
          <Words title={title} scene={scene}>
            {children}
          </Words>
        </PageBody>
      </View>
      {above ? top : null}
    </Frame>
  );
}

const SIDE = 18;
/** Between the words of a step. */
const GAP = 14;

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.paper },
  fill: { flex: 1 },
  beside: { flexDirection: "row" },
  top: { flexDirection: "row", paddingHorizontal: SIDE },
  floats: { position: "absolute", top: 0, start: 0, end: 0 },
  side: { flex: 1, flexDirection: "row", alignItems: "center" },
  last: { justifyContent: "flex-end" },
  body: { flex: 1, paddingHorizontal: SIDE },
  scene: { marginTop: -4, marginHorizontal: -SIDE },
  frame: { position: "absolute", top: 0, bottom: 0, start: 0, end: 0, overflow: "hidden" },
  light: {
    position: "absolute",
    top: "100%",
    start: 0,
    width: "100%",
    height: 240,
    transform: [{ scaleY: -1 }],
  },
  picture: { position: "absolute", bottom: 0, start: 0 },
  words: { flexGrow: 1, width: "100%", maxWidth: 470, alignSelf: "center", gap: GAP },
  // It is empty most of the time, and brings its own air when it is not.
  signal: { marginBottom: -GAP },
  middle: { justifyContent: "center" },
  title: { fontSize: 28, lineHeight: 39, letterSpacing: -0.35, textAlign: "center" },
  answer: { width: "100%", maxWidth: 470, alignSelf: "center", gap: 10 },
});
