import { EXPEDITION as c } from "@questify/shared";
import { Animated, StyleSheet, View } from "react-native";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { beat } from "#src/motion/timing.ts";
import { useGlide } from "#src/onboarding/use-glide.ts";

/** One page of the story: its line fills when the page is reached, from the side a person reads from. */
function Line({ told }: Readonly<{ told: boolean }>) {
  const { rtl } = useI18n();
  const scaleX = useGlide(told ? 1 : 0, beat.reveal);
  return (
    <View style={s.line}>
      <Animated.View
        style={[s.told, { transformOrigin: rtl ? "right" : "left", transform: [{ scaleX }] }]}
      />
    </View>
  );
}

/** The air over the line in a night that has a frame of its own. */
const INSIDE = 8;

/**
 * Over the night: how far the story is, and the way out of it. `count` is 0 while there is no story yet. In a wide window
 * the night begins `under` the top of it, and the line stands inside.
 */
export function StoryTop({
  index,
  count,
  under,
  onClose,
}: Readonly<{ index: number; count: number; under: number; onClose: () => void }>) {
  const { t } = useI18n();
  return (
    <View
      pointerEvents="box-none"
      style={[s.top, under === 0 ? null : { marginTop: under + INSIDE }]}
    >
      <View pointerEvents="box-none" style={s.row}>
        {count === 0 ? (
          <View style={s.lines} />
        ) : (
          <View
            accessible
            accessibilityLabel={t("onboarding.progress", { current: index + 1, total: count })}
            style={s.lines}
          >
            {Array.from({ length: count }, (_, at) => (
              <Line key={at} told={at <= index} />
            ))}
          </View>
        )}
        <RoundButton icon="close" label={t("common.close")} onPress={onClose} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  top: { alignSelf: "stretch", alignItems: "center" },
  row: { width: "100%", maxWidth: 512, flexDirection: "row", alignItems: "center", gap: 14 },
  lines: { flex: 1, flexDirection: "row", gap: 6 },
  line: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
    backgroundColor: `${c.cream}55`,
  },
  told: { width: "100%", height: "100%", borderRadius: 2, backgroundColor: c.gleam },
});
