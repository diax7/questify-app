import { EXPEDITION as c } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Guide, type Pose } from "#src/art/Guide.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { CARD_WIDEST } from "#src/event/next-card.ts";
import { guideIn, OVER_GUIDE, PAGE, type Stage } from "#src/event/stage.ts";
import { NAME_LINES, NAME_ROOM, nameType } from "#src/event/town-name.ts";
import { Enter } from "#src/motion/Enter.tsx";

/** The fennec at the edge of the card, with his shadow; he is not there where the card needs his place. */
function Stands({ pose, size }: Readonly<{ pose: Pose; size: number }>) {
  if (size === 0) return <View style={s.gone} />;
  return (
    <Enter index={2} rise={22} style={[s.guide, { marginBottom: -size * 0.035 }]}>
      <View style={[s.shadow, { width: size * 0.5, height: size * 0.06, bottom: size * 0.01 }]} />
      <Guide pose={pose} size={size} />
    </Enter>
  );
}

/** The facts under the name, or their place while they are on their way; they join a name that stands there already. */
function FactsLine({ waits, children }: Readonly<{ waits: boolean; children: ReactNode }>) {
  if (children === undefined) return <View style={waits && s.factsSoon} />;
  return (
    <Enter rise={0} style={s.facts}>
      {children}
    </Enter>
  );
}

/** What stands in front of the town: the event's name on its road with a few facts under it, and the fennec. */
export function TownFront({
  stage,
  name,
  dark,
  facts,
  pose,
  card,
}: Readonly<{
  stage: Stage;
  name: string;
  /** The town behind the words is dark. */
  dark: boolean;
  /** Left out while they are on their way. */
  facts?: ReactNode;
  /** The fennec comes `soon` once it is known what for, and his place waits; `null` when he does not come. */
  pose: Pose | "soon" | null;
  /** How high the card under him is, down to the end of its button, once that is known. */
  card?: number | undefined;
}>) {
  const [words, setWords] = useState<number>();
  const wide = stage.shape === "wide";
  // While the facts are on their way their place is kept, and so is his.
  const size = guideIn(stage, pose === "soon" ? undefined : words, card);
  const type = nameType(name, stage, useWindowDimensions().fontScale);
  const front = wide
    ? ({
        paddingTop: stage.words,
        height: stage.height - 30,
        justifyContent: "space-between",
      } as const)
    : { paddingTop: stage.words };
  return (
    <View style={[s.front, front]}>
      <Enter index={1}>
        <View style={s.words} onLayout={({ nativeEvent }) => setWords(nativeEvent.layout.height)}>
          <AppText
            accessibilityRole="header"
            variant="display"
            numberOfLines={NAME_LINES[stage.shape]}
            maxFontSizeMultiplier={NAME_ROOM}
            style={[s.name, type, { maxWidth: stage.road }, dark ? s.cream : null]}
          >
            {name}
          </AppText>
          <FactsLine waits={pose === "soon"}>{facts}</FactsLine>
        </View>
      </Enter>
      {pose === "soon" ? <View style={{ height: OVER_GUIDE + size }} /> : null}
      {pose === null || pose === "soon" ? null : <Stands pose={pose} size={size} />}
    </View>
  );
}

/** Where the card with the next step stands: at the fennec's feet, as wide as it reads well. */
export const step = {
  width: "100%",
  maxWidth: CARD_WIDEST,
  alignSelf: "center",
  paddingHorizontal: PAGE,
} as const;

const s = StyleSheet.create({
  // The fennec stands on the edge of the card below it.
  front: { zIndex: 2 },
  words: { alignItems: "center", gap: 8, paddingHorizontal: PAGE },
  name: { textAlign: "center", color: c.ink },
  cream: {
    color: c.cream,
    textShadowColor: "#1B0F05C0",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  facts: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6 },
  factsSoon: { minHeight: 27 },
  guide: { alignSelf: "center", alignItems: "center", marginTop: OVER_GUIDE },
  gone: { height: OVER_GUIDE },
  shadow: {
    position: "absolute",
    borderRadius: 60,
    backgroundColor: "#2B180A22",
    boxShadow: "0 0 7px 2px #2B180A22",
  },
});
