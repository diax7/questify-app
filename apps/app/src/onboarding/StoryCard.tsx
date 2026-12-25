import type { IntroCardKey } from "@questify/shared";
import { useEffect } from "react";
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText } from "#src/components/AppText.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { beat } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import { CARD_TITLES } from "#src/onboarding/intro-flow.ts";
import { StoryScene } from "#src/onboarding/StoryScene.tsx";
import { LARGEST, LOW, type StoryStage } from "#src/onboarding/story-stage.ts";
import type { StoryRun } from "#src/onboarding/use-story.ts";

/** Android reads the title's live region; an iPhone has none, so a screen reader is told the new card's title. */
function useSaid(title: string, index: number): void {
  useEffect(() => {
    if (Platform.OS === "ios" && index > 0) AccessibilityInfo.announceForAccessibility(title);
  }, [title, index]);
}

/** The line of a `Moment` above the page, and the page's own first gap. */
const ABOVE = 60;

/** The title of a card. The first one waits until the invitation has gone past behind it, down the road. */
function Title({ card, low }: Readonly<{ card: IntroCardKey; low: boolean }>) {
  const { t } = useI18n();
  const due = useAfter(true, card === "join" ? beat.arrive + beat.press : beat.stagger);
  return (
    <Enter when={due}>
      <AppText
        accessibilityRole="header"
        variant="display"
        maxFontSizeMultiplier={LARGEST}
        style={[s.title, low && s.small]}
      >
        {t(CARD_TITLES[card])}
      </AppText>
    </Enter>
  );
}

/**
 * One card of the story: its title and its picture on the road. A tap on the half a person reads towards goes on, a tap
 * on the other one goes back.
 */
export function StoryCard({
  card,
  story,
  stage,
}: Readonly<{ card: IntroCardKey; story: StoryRun; stage: StoryStage }>) {
  const { t, rtl } = useI18n();
  const { width, height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const { index, next, back } = story;
  useSaid(t(CARD_TITLES[card]), index);
  const onTap = ({ nativeEvent: { pageX } }: GestureResponderEvent) => {
    if (pageX > width / 2 === rtl) back();
    else next();
  };
  return (
    <View onStartShouldSetResponder={() => true} onResponderRelease={onTap} style={s.card}>
      <View style={{ height: Math.max(0, stage.words - top - ABOVE) }} />
      <View accessibilityLiveRegion="polite" style={[s.words, { minHeight: stage.lines }]}>
        <Title key={card} card={card} low={height < LOW} />
      </View>
      <StoryScene
        key={index}
        card={card}
        height={stage.scene}
        reach={stage.reach}
        far={stage.far}
      />
    </View>
  );
}

const s = StyleSheet.create({
  card: { flexGrow: 1 },
  // The invitation comes down the road behind the words.
  words: { zIndex: 1 },
  title: {
    textAlign: "center",
    letterSpacing: -0.3,
    textShadowColor: "#1B0F05C0",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  small: { fontSize: 26, lineHeight: 36 },
});
