import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { useTone, type Tone } from "#src/components/Tone.tsx";

/** `good` is done or open, `hot` ends soon or shines, `bad` went wrong, `calm` is any other fact. */
export type TagTone = "good" | "hot" | "bad" | "calm";

type Look = Readonly<Record<TagTone, Readonly<{ ink: string; ground: string }>>>;

const LOOKS: Readonly<Record<Tone, Look>> = {
  paper: {
    good: { ink: c.pine, ground: "#164D4117" },
    hot: { ink: c.brassInk, ground: "#E8BC7045" },
    bad: { ink: c.error, ground: "#973A2118" },
    calm: { ink: c.shade, ground: "#7A542017" },
  },
  night: {
    good: { ink: c.cream, ground: "#FFF9EF24" },
    hot: { ink: c.gleam, ground: "#E8BC703D" },
    bad: { ink: "#FFC2AC", ground: "#D8603B40" },
    calm: { ink: c.sand, ground: "#FFF9EF1A" },
  },
};

/** A short state on a card: at most three words, with a picture or a line icon. */
export function Tag({
  label,
  tone = "calm",
  icon,
  art,
  lead,
  raised = false,
}: Readonly<{
  label: string;
  tone?: TagTone;
  icon?: LineIcon;
  art?: ArtName;
  /** A picture the event chooses, 17 wide, such as its own coin. */
  lead?: ReactNode;
  /** On a picture: an ivory chip, readable over any colour. */
  raised?: boolean;
}>) {
  const under = useTone();
  const { ink, ground } = LOOKS[raised ? "paper" : under][tone];
  return (
    <View style={[s.tag, raised ? s.raised : { backgroundColor: ground }]}>
      {lead}
      {art === undefined ? null : <Art name={art} size={raised ? 21 : 17} />}
      {icon === undefined ? null : <Ionicons name={icon} size={16} color={ink} aria-hidden />}
      <AppText variant="label" style={[s.word, { color: ink }]}>
        {label}
      </AppText>
    </View>
  );
}

const s = StyleSheet.create({
  tag: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
    gap: 5,
    minHeight: 26,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 13,
  },
  word: { fontSize: 13, lineHeight: 19, flexShrink: 1 },
  raised: { backgroundColor: "#FFF9EFF2", boxShadow: "0 2px 7px #3A241026" },
});
