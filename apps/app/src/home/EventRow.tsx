import { EXPEDITION as c, publicPicturePath } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Row } from "#src/components/Row.tsx";
import { eventName } from "#src/event/event-name.ts";
import type { Phase } from "#src/home/now.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { EventCover, type Covered } from "#src/join/EventCover.tsx";

type Listed = Covered & Readonly<{ joinCode: string }>;

/** The gate of an event further off: its picture in a small arch, in the dusk until it begins and pale once it is over. */
function GateThumb({ event, phase }: Readonly<{ event: Listed; phase: Phase }>) {
  const small = event.banner && publicPicturePath(event.joinCode, "banner", "small");
  return (
    <View style={s.gate}>
      <EventCover event={{ ...event, banner: small }} past={phase === "over"} />
      {phase === "soon" ? <View style={[StyleSheet.absoluteFill, s.dusk]} /> : null}
      <View style={[StyleSheet.absoluteFill, s.line]} />
    </View>
  );
}

/** One event as a line of a list: its gate, its name in the app's language and one fact about it; `facts` stand under them. */
export function EventRow({
  event,
  phase,
  note,
  facts,
  onPress,
}: Readonly<{
  event: Listed;
  phase: Phase;
  note?: string | undefined;
  facts?: ReactNode;
  onPress: () => void;
}>) {
  const { language } = useI18n();
  return (
    <Row
      lead={<GateThumb event={event} phase={phase} />}
      title={eventName(event, language)}
      note={note}
      facts={facts}
      onPress={onPress}
    />
  );
}

const ARCH = { borderRadius: 10, borderTopStartRadius: 24, borderTopEndRadius: 24 } as const;

const s = StyleSheet.create({
  gate: { width: 48, height: 54, overflow: "hidden", backgroundColor: c.sand, ...ARCH },
  dusk: { backgroundColor: "#2B1C3A", opacity: 0.34 },
  line: { borderWidth: 1.5, borderColor: c.edge, ...ARCH },
});
