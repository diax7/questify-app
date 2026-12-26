import { EXPEDITION as c, type MemberSponsor } from "@questify/shared";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Art } from "#src/art/Art.tsx";
import { Guide } from "#src/art/Guide.tsx";
import { IDEA_ART, pictureKind, questArt } from "#src/art/meaning.ts";
import { CurrencyIcon } from "#src/components/Amount.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { EndsTag, useClockFor } from "#src/event/EndsTag.tsx";
import { PresentedBy } from "#src/event/PresentedBy.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Changed } from "#src/trail/Changed.tsx";
import { At, Words } from "#src/trail/Scene.tsx";
import { Spark } from "#src/trail/Spark.tsx";
import type { StopView } from "#src/trail/stop-state.ts";
import { SPANS, brought, during, type Playing } from "#src/trail/trail-moment.ts";
import { DISC, SEAL, partsOf, type Box, type StopRow } from "#src/trail/trail-path.ts";

type Parts = ReturnType<typeof partsOf>;

const boxAround = (x: number, y: number, size: number): Box => ({
  x: x - size / 2,
  y: y - size / 2,
  width: size,
  height: size,
});

/** The light of the lamp on the post. */
const GLOW = 210;
/** The coin, or the check that takes its place. */
const COIN = 20;

/** The light of the lamp on the ground, under everything that stands there. */
function Glow({ parts, playing }: Readonly<{ parts: Parts; playing: Playing | undefined }>) {
  const opacity = brought(playing, SPANS.lamp, [0, 1]);
  const scale = brought(playing, SPANS.lamp, [0.55, 1]);
  return (
    <At box={boxAround(parts.lamp.x, parts.lamp.y, GLOW)}>
      <Animated.View style={{ opacity, transform: [{ scale }] }}>
        <Art name="light-lantern" size={GLOW} />
      </Animated.View>
    </At>
  );
}

/** The post beside a stop, its lamp hanging in front of it. It burns once the quest was done, also if it can be done again. */
function Post({
  parts,
  view,
  playing,
}: Readonly<{ parts: Parts; view: StopView; playing: Playing | undefined }>) {
  const { rtl } = useI18n();
  const { width, height } = parts.post;
  return (
    <At
      box={parts.post}
      turned={parts.atStart === rtl}
      style={view.look === "shut" && !view.lit ? s.asleepPost : null}
    >
      <Changed
        from="post-unlit"
        to="post-lit"
        done={view.lit}
        playing={playing}
        span={SPANS.lamp}
        size={width}
        aspect={width / height}
      />
    </At>
  );
}

/** What waits for a stop: its quest's picture on a disc, brighter the sooner it can be played. */
export function Disc({
  type,
  view,
  size,
}: Readonly<{ type: string; view: StopView; size: number }>) {
  const open = view.look === "open" || view.look === "done";
  return (
    <View
      style={[
        s.disc,
        { width: size, height: size, borderRadius: size / 2 },
        open ? null : s.asleep,
      ]}
    >
      <Art
        name={questArt(type).icon}
        size={Math.round(size * 0.64)}
        style={open ? null : s.faint}
      />
    </View>
  );
}

/** The seal of a finished quest. In the moment it lands on the picture it takes the place of. */
function Seal({
  parts,
  type,
  view,
  playing,
}: Readonly<{ parts: Parts; type: string; view: StopView; playing: Playing | undefined }>) {
  const seal = <Art name={questArt(type).seal} size={SEAL} />;
  if (playing === undefined) return <At box={parts.seal}>{seal}</At>;
  const { clock } = playing;
  const [from, to] = SPANS.seal;
  const landing = {
    opacity: during(clock, [from, (from + to) / 2], [0, 1]),
    transform: [{ scale: during(clock, SPANS.seal, [1.5, 1]) }],
  };
  return (
    <>
      <At box={parts.disc}>
        <Animated.View style={{ opacity: during(clock, SPANS.seal, [1, 0]) }}>
          <Disc type={type} view={view} size={DISC} />
        </Animated.View>
      </At>
      <At box={parts.seal}>
        <Animated.View style={landing}>{seal}</Animated.View>
      </At>
    </>
  );
}

/** The hourglass at the foot of a disc, as on its seal: the event's team looks at the answer. */
function Waiting({ parts }: Readonly<{ parts: Parts }>) {
  const { x, y } = parts.disc;
  return (
    <At box={boxAround(x + DISC - 10, y + DISC - 10, 30)}>
      <Art name={IDEA_ART.time} size={30} />
    </At>
  );
}

type Moment = Readonly<{ playing?: Playing | undefined }>;

/** The event's coin, or the check of a finished quest. In the moment one becomes the other as the seal lands. */
function Mark({ look, playing }: Pick<StopView, "look"> & Moment) {
  if (look !== "done") return <CurrencyIcon size={COIN} />;
  return (
    <View style={s.mark}>
      {playing === undefined ? null : (
        <Animated.View
          style={[StyleSheet.absoluteFill, { opacity: during(playing.clock, SPANS.seal, [1, 0]) }]}
        >
          <CurrencyIcon size={COIN} />
        </Animated.View>
      )}
      <Animated.View style={{ opacity: brought(playing, SPANS.seal, [0, 1]) }}>
        <Art name={IDEA_ART.done} size={18} />
      </Animated.View>
    </View>
  );
}

/** What it gives, or what it gave. */
function Points({ points, look, playing }: Pick<StopView, "points" | "look"> & Moment) {
  if (points === null) return null;
  return (
    <View style={s.points}>
      <Mark look={look} playing={playing} />
      <AppText variant="label" style={s.number}>
        {points}
      </AppText>
    </View>
  );
}

/** Until when it can be done, in the part Home shows it with. */
function Ends({ endsAt, zone }: Readonly<{ endsAt: string; zone: string }>) {
  return <EndsTag endsAt={endsAt} now={useClockFor(endsAt)} zone={zone} />;
}

function Fact({ mark }: Pick<StopView, "mark">) {
  if (mark === null) return null;
  const { ends, ...tag } = mark;
  return <View style={s.fact}>{ends === undefined ? <Tag {...tag} /> : <Ends {...ends} />}</View>;
}

/** What a stop gives, beside its one fact, the more urgent of the two first. What does not fit on the line has one of its own. */
export function Worth({
  view,
  style,
  playing,
  unsaid,
}: Readonly<{ view: StopView; style?: StyleProp<ViewStyle>; unsaid?: boolean }> & Moment) {
  const { points, mark, look } = view;
  if (points === null && mark === null) return null;
  const hot = mark?.tone === "hot";
  return (
    <View aria-hidden={unsaid} style={[s.worth, style]}>
      {hot ? <Fact mark={mark} /> : null}
      <Points points={points} look={look} playing={playing} />
      {hot ? null : <Fact mark={mark} />}
    </View>
  );
}

/** The name of a stop, and what it gives. */
function Label({
  parts,
  view,
  sponsor,
  words,
  playing,
}: Readonly<{
  parts: Parts;
  view: StopView;
  sponsor: MemberSponsor | undefined;
  words: number;
}> &
  Moment) {
  const atEnd = !parts.atStart;
  // One line: on the road what has no room on it is left out whole, never cut.
  const line = { height: Math.round(28 * words) };
  return (
    <Words box={parts.words} style={[s.words, atEnd && s.far]}>
      <AppText
        variant="label"
        numberOfLines={2}
        style={[s.title, view.look === "shut" && s.quiet, atEnd && TO_END]}
      >
        {view.title}
      </AppText>
      {/* The stop's own name says all of it: here it is only seen. */}
      <Worth unsaid view={view} style={[line, atEnd && s.atEnd]} playing={playing} />
      <PresentedBy unsaid small sponsor={sponsor} />
    </Words>
  );
}

/** Words that end where their box ends. A phone reads "right" as the end of the line, a browser as the right. */
export const TO_END = {
  textAlign: Platform.OS === "web" ? "end" : "right",
} as unknown as TextStyle;

/** The fennec leaves the stop that has just been finished. */
function Leaving({ parts, playing }: Readonly<{ parts: Parts; playing: Playing }>) {
  const { rtl } = useI18n();
  const { x, y } = parts.middle;
  return (
    <At box={boxAround(x, y - 78, 100)}>
      <Animated.View style={{ opacity: during(playing.clock, SPANS.seal, [1, 0]) }}>
        <Guide pose="lantern" size={100} lively={false} flip={parts.atStart === rtl} />
      </Animated.View>
    </At>
  );
}

/** One quest on the trail. It is one button in every state: its page says what cannot be said here. */
export function Stop({
  row,
  view,
  sponsor,
  width,
  words,
  playing,
  onOpen,
}: Readonly<{
  row: StopRow;
  view: StopView;
  sponsor: MemberSponsor | undefined;
  width: number;
  words: number;
  playing: Playing | undefined;
  onOpen: (questId: string) => void;
}>) {
  const parts = partsOf(row, width, words);
  const { id } = row.quest;
  const type = pictureKind(row.quest);
  return (
    <>
      {view.lit ? <Glow parts={parts} playing={playing} /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={view.said}
        onPress={() => onOpen(id)}
        style={({ pressed }) => [s.whole, { height: parts.zone }, pressed && s.pressed]}
      >
        {view.look === "done" ? (
          <Seal parts={parts} type={type} view={view} playing={playing} />
        ) : (
          <At box={parts.disc}>
            <Disc type={type} view={view} size={DISC} />
          </At>
        )}
        {view.look === "waiting" ? <Waiting parts={parts} /> : null}
        <Label parts={parts} view={view} sponsor={sponsor} words={words} playing={playing} />
      </Pressable>
      <Post parts={parts} view={view} playing={playing} />
      {playing?.walks === true ? <Leaving parts={parts} playing={playing} /> : null}
      {playing === undefined ? null : <Spark playing={playing} />}
    </>
  );
}

const s = StyleSheet.create({
  whole: { position: "absolute", top: 0, start: 0, end: 0 },
  pressed: { opacity: 0.72 },
  asleepPost: { opacity: 0.5 },
  disc: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: c.edge,
    backgroundColor: c.ivory,
    boxShadow: "0 4px 10px #1A0F0555",
  },
  asleep: { backgroundColor: "#2F1F0F", borderColor: "#8A6A45" },
  faint: { opacity: 0.45 },
  words: { justifyContent: "center", gap: 3 },
  /** On the far side everything ends where the medallion begins. */
  far: { alignItems: "flex-end" },
  title: { fontSize: 17, lineHeight: 24 },
  quiet: { color: "#D2B892" },
  worth: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignContent: "flex-start",
    alignItems: "center",
    columnGap: 8,
    overflow: "hidden",
  },
  atEnd: { justifyContent: "flex-end" },
  points: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 28 },
  mark: { width: COIN, height: COIN, alignItems: "center", justifyContent: "center" },
  /** Its words go on in a second line rather than past the edge of a card. */
  fact: { flexShrink: 1, minHeight: 28, justifyContent: "center" },
  number: { fontSize: 15, lineHeight: 22 },
});
