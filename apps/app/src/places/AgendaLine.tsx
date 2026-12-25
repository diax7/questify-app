import { EXPEDITION as c } from "@questify/shared";
import type { RefObject } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Halo } from "#src/motion/Breathe.tsx";
import type { Phase, Stop } from "#src/places/day.ts";
import { LampPost } from "#src/places/LampPost.tsx";
import { SessionCard, SessionLine, type CardProps } from "#src/places/SessionCard.tsx";

/** The hours stand in the first column, the line in the second, the sessions beside it. */
const HOURS = 48;
const LINE = 26;

/** The longer nothing is on, the further apart two sessions stand, up to a point. */
const roomOver = (gap: number): number => (gap < 20 ? 0 : Math.min(48, 6 + gap / 5));

/** What marks a session on the line: a lantern that burns while it runs, else a dot. */
function Mark({ phase }: Readonly<{ phase: Phase }>) {
  if (phase !== "now") return <View style={[s.dot, phase === "past" ? s.gone : s.ahead]} />;
  return (
    <View style={s.lantern}>
      <View style={s.light}>
        <Halo size={40} color={c.gleam} />
      </View>
      <Art name="lantern-lit" size={34} />
    </View>
  );
}

/** When it begins, once for all that begin together. */
const Hour = ({ hour, phase }: Pick<Stop, "hour" | "phase">) => (
  <View style={s.hours}>
    <AppText
      variant="label"
      maxFontSizeMultiplier={1.25}
      style={[s.hour, phase === "past" && s.faint, phase === "now" && s.lit]}
    >
      {hour ?? ""}
    </AppText>
  </View>
);

/** One session on the line of hours. */
export function StopRow({
  stop: { session, phase, hour, gap },
  first,
  named,
  ...card
}: Omit<CardProps, "session" | "phase"> &
  Readonly<{
    stop: Stop;
    first: boolean;
    /** A notice or a link led here: it is framed, as the chosen place on the map is. */
    named: boolean;
  }>) {
  const over = first ? 0 : roomOver(gap);
  const past = phase === "past";
  return (
    <View style={[s.row, { paddingTop: over }]}>
      <View style={[s.rope, past ? s.walked : s.open, first && s.starts]} />
      <Hour hour={hour} phase={phase} />
      <View style={s.mark}>
        <Mark phase={phase} />
      </View>
      <View style={s.card}>
        <View style={named && s.named}>
          {past ? (
            <SessionLine session={session} onOpen={card.onOpen} />
          ) : (
            <SessionCard session={session} phase={phase} {...card} />
          )}
        </View>
      </View>
    </View>
  );
}

/** The lamp post of this moment: it burns between two sessions, and is out once the last one is over. */
export function LampRow({
  words,
  lit,
  seen,
}: Readonly<{ words: string; lit: boolean; seen: RefObject<boolean> }>) {
  return (
    <View style={s.row}>
      <View style={[s.rope, lit ? s.open : s.walked, !lit && s.ends]} />
      {lit ? <View style={[s.rope, s.walked, s.halfway]} /> : null}
      <View style={s.hours} />
      <View style={s.mark}>
        <LampPost lit={lit} seen={seen} />
      </View>
      <View style={s.moment}>
        <AppText variant="label" style={lit ? s.lit : s.faint}>
          {words}
        </AppText>
        {lit ? <View style={s.across} /> : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", paddingBottom: 12 },
  rope: {
    position: "absolute",
    top: 0,
    bottom: -1,
    start: HOURS + LINE / 2 - 1.5,
    width: 3,
  },
  walked: { backgroundColor: c.edge },
  open: { backgroundColor: c.rule },
  halfway: { bottom: "50%" },
  starts: { top: 22 },
  ends: { bottom: 22 },
  hours: { width: HOURS, paddingTop: 13, alignItems: "flex-start" },
  hour: { fontSize: 14, lineHeight: 20, writingDirection: "ltr" },
  faint: { color: c.shade },
  lit: { color: c.brassInk },
  mark: { width: LINE, alignItems: "center" },
  dot: { width: 13, height: 13, borderRadius: 7, borderWidth: 3, marginTop: 16 },
  gone: { backgroundColor: c.edge, borderColor: c.edge },
  ahead: { backgroundColor: c.ivory, borderColor: c.edge },
  lantern: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  light: { position: "absolute", top: 2, width: 40, height: 40 },
  card: { flex: 1, minWidth: 0, paddingStart: 8 },
  named: { borderRadius: 20, boxShadow: `0 0 0 2.5px ${c.pine}` },
  moment: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingStart: 20,
    minHeight: 72,
  },
  across: { flex: 1, height: 2, borderRadius: 1, backgroundColor: c.gleam },
});
