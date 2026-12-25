import { Children, Fragment, isValidElement, type ComponentProps, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Painted } from "#src/art/Painted.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { EventPage } from "#src/event/EventScreen.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { STUD, Stud } from "#src/places/Stud.tsx";

/** Dark wood with the light of a lantern on its upper part. */
const Wood = () => (
  <View pointerEvents="none" style={s.wood}>
    <Painted name="souk-wall" mode="cover" style={s.whole} />
    <Painted name="light-lantern" style={s.light} />
  </View>
);

/** A name with more letters than this stands smaller, so that more of it fits on its two lines. */
const LONG = 28;

/** The event's board: a page of dark wood by lantern light, on which papers hang. As wide as people can read. */
export const BoardPage = ({
  title,
  children,
  ...page
}: Pick<ComponentProps<typeof EventPage>, "pull" | "children"> & Readonly<{ title: string }>) => (
  <EventPage
    tone="night"
    backdrop={<Wood />}
    scroll
    title={title}
    fine={title.length > LONG}
    {...page}
  >
    <View style={s.board}>{children}</View>
  </EventPage>
);

/** Something that hangs on the board by its studs; `at` is its turn when the page comes. */
export const Hung = ({
  at = 0,
  studs = 1,
  style,
  children,
}: Readonly<{ at?: number; studs?: 1 | 2; style?: StyleProp<ViewStyle>; children: ReactNode }>) => (
  <Enter index={at}>
    <View style={style}>
      {children}
      {studs === 1 ? (
        <Stud place={s.middle} />
      ) : (
        <>
          <Stud place={s.first} />
          <Stud place={s.last} />
        </>
      )}
    </View>
  </Enter>
);

/** One paper on the board, with a name over it when what stands on it does not say itself what it is. */
export const Notice = ({
  title,
  children,
  ...hung
}: Pick<ComponentProps<typeof Hung>, "at" | "studs" | "children"> &
  Readonly<{ title?: string }>) => (
  <Hung {...hung}>
    <View style={s.paper}>
      <OnTone tone="paper">
        {title === undefined ? null : (
          <AppText variant="title" accessibilityRole="header" style={s.title}>
            {title}
          </AppText>
        )}
        {children}
      </OnTone>
    </View>
  </Hung>
);

/** Lines on a paper with a fine rule between them, which starts where their words start. */
export function Lines({
  bare = false,
  children,
}: Readonly<{
  /** Lines of words alone, without a picture before them. */
  bare?: boolean;
  children: ReactNode;
}>) {
  const lines = Children.toArray(children).filter(isValidElement);
  return (
    <View>
      {lines.map((line, at) => (
        <Fragment key={line.key ?? at}>
          {at === 0 ? null : <View style={[s.rule, bare && s.edge]} />}
          {line}
        </Fragment>
      ))}
    </View>
  );
}

/** The papers while what stands on them is on its way. */
export const BoardOutline = ({ heights }: Readonly<{ heights: readonly number[] }>) => (
  <Loading>
    <View style={s.bones}>
      {heights.map((height, at) => (
        <Bone key={at} height={height} radius={6} />
      ))}
    </View>
  </Loading>
);

const RULE = "#C9A56A";

const s = StyleSheet.create({
  wood: { ...StyleSheet.absoluteFill, overflow: "hidden", backgroundColor: "#52361C" },
  whole: { ...StyleSheet.absoluteFill, width: "100%", height: "100%" },
  light: {
    position: "absolute",
    top: -190,
    start: "-25%",
    width: "150%",
    height: 640,
    opacity: 0.42,
  },
  board: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    gap: 24,
    paddingTop: 12,
  },
  paper: {
    overflow: "hidden",
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: "#FBF0D9",
    boxShadow: "0 10px 22px #1A0D0573, 0 2px 4px #1A0D0559, inset 0 0 26px #D9B26A40",
  },
  title: { fontSize: 19, lineHeight: 29, paddingHorizontal: 16, paddingTop: 10 },
  middle: { top: -STUD / 2 + 1, start: "50%", marginStart: -STUD / 2 },
  first: { top: 7, start: 7 },
  last: { top: 7, end: 7 },
  rule: { height: 1, marginStart: 74, backgroundColor: RULE, opacity: 0.4 },
  edge: { marginStart: 16 },
  bones: { gap: 24 },
});
