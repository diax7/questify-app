import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Button } from "#src/components/Controls.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import type { Ending, IntroVariant } from "#src/onboarding/intro-flow.ts";
import { LOW } from "#src/onboarding/story-stage.ts";
import type { StoryRun } from "#src/onboarding/use-story.ts";

type Ways = Readonly<{ joined: boolean; story: StoryRun; onEnd: (ending: Ending) => void }>;

/** Under the main button: the events, and "Next" for a person whose cards wait for a tap. */
function Second({ joined, story: { byHand, last, next }, onEnd }: Ways) {
  const { t } = useI18n();
  return (
    <View style={s.second}>
      {joined ? null : (
        <View style={s.half}>
          <Button kind="text" label={t("onboarding.explore")} onPress={() => onEnd("explore")} />
        </View>
      )}
      {byHand ? (
        <View style={s.half}>
          {last ? null : <Button kind="quiet" label={t("onboarding.next")} onPress={next} />}
        </View>
      ) : null}
    </View>
  );
}

/** The ways to an event, there from the first card. Somebody who has just joined one has a single way: into it (R14). */
export function WaysOn({
  variant,
  story,
  onEnd,
}: Readonly<{ variant: IntroVariant; story: StoryRun; onEnd: (ending: Ending) => void }>) {
  const { t } = useI18n();
  const joined = variant.kind === "joined";
  const low = useWindowDimensions().height < LOW;
  return (
    <Enter index={2} style={s.ways}>
      {joined ? (
        <Button tall={64} label={t("arrival.goIn")} onPress={() => onEnd("skip")} />
      ) : (
        <Button tall={low ? 56 : 64} label={t("onboarding.scan")} onPress={() => onEnd("scan")} />
      )}
      {joined && !story.byHand ? null : <Second joined={joined} story={story} onEnd={onEnd} />}
    </Enter>
  );
}

const s = StyleSheet.create({
  ways: { gap: 8 },
  // Its room stays when the last card has no "Next", so nothing jumps.
  second: { flexDirection: "row", gap: 12, minHeight: 50, alignItems: "center" },
  half: { flex: 1 },
});
