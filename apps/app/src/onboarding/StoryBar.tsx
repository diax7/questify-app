import { EXPEDITION as c } from "@questify/shared";
import { Animated, StyleSheet, View } from "react-native";
import { Button } from "#src/components/Controls.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { beat } from "#src/motion/timing.ts";
import { useGlide } from "#src/onboarding/use-glide.ts";
import type { StoryRun } from "#src/onboarding/use-story.ts";

/** One line for each card. The one that shows fills while it plays, from the side a person reads from. */
function Lines({ count, story }: Readonly<{ count: number; story: StoryRun }>) {
  const { t, rtl } = useI18n();
  const { index, gone, byHand, over } = story;
  return (
    <View
      accessible
      accessibilityLabel={t("onboarding.progress", { current: index + 1, total: count })}
      style={s.lines}
    >
      {Array.from({ length: count }, (_, at) => {
        const full = at < index || (at === index && (byHand || over));
        return (
          <View key={at} style={s.line}>
            <Animated.View
              style={[
                s.gone,
                {
                  transformOrigin: rtl ? "right" : "left",
                  transform: [{ scaleX: full ? 1 : at === index ? gone : 0 }],
                },
              ]}
            />
          </View>
        );
      })}
    </View>
  );
}

/** Over the town: how far the story is, a way to hold it, and a way past it. */
export function StoryBar({
  count,
  story,
  onSkip,
}: Readonly<{
  count: number;
  story: StoryRun;
  /** Left out where the one button below leads the same way. */
  onSkip?: (() => void) | undefined;
}>) {
  const { t } = useI18n();
  const { byHand, over, paused, pause } = story;
  const opacity = useGlide(1, beat.arrive, 0);
  return (
    <Animated.View pointerEvents="box-none" style={[s.bar, { opacity }]}>
      <Lines count={count} story={story} />
      <View pointerEvents="box-none" style={s.tools}>
        {byHand || over ? (
          <View />
        ) : (
          <RoundButton
            icon={paused ? "play" : "pause"}
            label={t(paused ? "arrival.play" : "arrival.pause")}
            onPress={pause}
          />
        )}
        {onSkip === undefined ? null : (
          <Button kind="text" label={t("onboarding.skip")} onPress={onSkip} />
        )}
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  // As wide as the buttons at the foot, and over them in a wide window.
  bar: { alignSelf: "center", width: "100%", maxWidth: 512, gap: 8 },
  lines: { flexDirection: "row", gap: 6, paddingVertical: 2 },
  line: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
    backgroundColor: `${c.cream}55`,
  },
  gone: { height: "100%", width: "100%", borderRadius: 2, backgroundColor: c.gleam },
  tools: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});
