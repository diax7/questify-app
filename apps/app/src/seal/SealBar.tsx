import type { Ref } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { Guide } from "#src/art/Guide.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { chip, PurseChip } from "#src/event/PurseChip.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Nudge } from "#src/motion/Nudge.tsx";
import { plus } from "#src/seal/seal-words.ts";

/** What an answer in review will pay (FR-409): beside the purse, and not in it yet. */
function Waiting({ points }: Readonly<{ points: number }>) {
  const { t, language } = useI18n();
  const amount = plus(points, language);
  return (
    <View accessible accessibilityLabel={`${t("town.inReview")} ${amount}`} style={s.chip}>
      <Art name={IDEA_ART.time} size={24} />
      <AppText variant="label" style={s.ink}>
        {amount}
      </AppText>
    </View>
  );
}

/** The line at the top of a moment: the purse that coins fly to, and at a festive event the fennec, who cheers. */
export function SealBar({
  balance,
  purse,
  jumps,
  waiting = 0,
  cheers = false,
}: Readonly<{
  /** Null for an event that shows no purse. */
  balance: number | null;
  purse: Ref<View>;
  jumps: boolean;
  waiting?: number;
  cheers?: boolean;
}>) {
  return (
    <View style={s.bar}>
      {cheers ? (
        <Enter rise={0} from={0.9}>
          <Guide pose="cheer" size={56} lively={false} />
        </Enter>
      ) : null}
      <View style={s.fill} />
      {waiting > 0 ? <Waiting points={waiting} /> : null}
      {balance === null ? null : (
        <Nudge cue={jumps}>
          <View ref={purse}>
            <PurseChip balance={balance} />
          </View>
        </Nudge>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 8 },
  fill: { flex: 1 },
  chip,
  ink: { color: "#352517" },
});
