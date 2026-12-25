import type { IntroCardKey, Language } from "@questify/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { Moment } from "#src/components/Moment.tsx";
import { TextureLayer } from "#src/components/Realm.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { beat } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import {
  destinationFor,
  firstLight,
  hasLanguageStep,
  hasMoon,
  introCards,
  isDusk,
  isMirrored,
  isTold,
  townOf,
  variantFromParams,
  type Destination,
  type Ending,
  type IntroVariant,
} from "#src/onboarding/intro-flow.ts";
import { resolveIntroOrder } from "#src/onboarding/intro-order.ts";
import { readIntroState, writeIntroState, type IntroState } from "#src/onboarding/intro-state.ts";
import { Greeting, LanguageButtons } from "#src/onboarding/LanguageStep.tsx";
import { StoryBar } from "#src/onboarding/StoryBar.tsx";
import { StoryCard } from "#src/onboarding/StoryCard.tsx";
import { StoryTown } from "#src/onboarding/StoryTown.tsx";
import { storyStage, type StoryStage } from "#src/onboarding/story-stage.ts";
import { useStory, type StoryRun } from "#src/onboarding/use-story.ts";
import { WaysOn } from "#src/onboarding/WaysOn.tsx";

function goTo(destination: Destination): void {
  if (destination === "back") {
    if (router.canGoBack()) router.back();
    else router.replace("/home");
    return;
  }
  router.replace(destination.replace);
  if (destination.after !== undefined) router.push(destination.after);
}

/**
 * How far this install is in the intro, and the cards in the platform's order (T-802b): the last working copy at once,
 * else the fresh configuration if it arrives in a moment, else the shipped order. Both are read once, so nothing changes
 * under the player, and are undefined until then. For an intro that this install has `told` already they stay so.
 */
function useKnown(variant: IntroVariant) {
  const [stored, setStored] = useState<IntroState>();
  const [order, setOrder] = useState<readonly IntroCardKey[]>();
  useEffect(() => {
    let current = true;
    void readIntroState(keyValueStore).then((state) => {
      if (current) setStored(state);
    });
    void resolveIntroOrder({ client: api.client, store: keyValueStore }).then((cards) => {
      if (current) setOrder(cards);
    });
    return () => {
      current = false;
    };
  }, []);
  const told = stored !== undefined && isTold(variant, stored);
  return { stored: told ? undefined : stored, order, told };
}

/** The language, chosen with one tap. The other one starts the app again in its own direction (ADR-110). */
function useLanguageChoice() {
  const { language, switchLanguage } = useI18n();
  const [chosen, setChosen] = useState<Language>();
  const [done, setDone] = useState(false);
  const choose = async (next: Language) => {
    setChosen(next);
    // First, so the cards come next after the app has started again.
    await writeIntroState(keyValueStore, "language");
    try {
      if (next !== language) {
        await switchLanguage(next);
        return;
      }
    } catch {
      // It could not be saved: the app stays as it is, and the cards follow in the language it has.
    }
    setDone(true);
  };
  return { chosen, done, choose };
}

/** Every ending goes where `destinationFor` says, once. Nothing but one flag is stored (FR-1800). */
function useEnding(variant: IntroVariant): (ending: Ending) => void {
  const leaving = useRef(false);
  return useCallback(
    (ending: Ending) => {
      if (leaving.current) return;
      leaving.current = true;
      void (async () => {
        if (variant.kind !== "replay") await writeIntroState(keyValueStore, "seen");
        goTo(destinationFor(variant, ending));
      })();
    },
    [variant],
  );
}

/** What the screen shows now: nothing yet, the language, or the story. The first card marks the intro seen (FR-1802). */
function useIntro(variant: IntroVariant, onEnd: (ending: Ending) => void) {
  const { stored, order, told } = useKnown(variant);
  const { chosen, done, choose } = useLanguageChoice();
  const cards = useMemo(() => introCards(variant, order ?? []), [variant, order]);
  const known = stored !== undefined;
  const asks = known && hasLanguageStep(variant, done || stored === "language");
  const begins = known && !asks && order !== undefined;
  // The lantern of the splash screen goes to its post first; elsewhere the first card is there at once.
  const begun = useAfter(begins, variant.kind === "first" ? beat.fly : 0);
  const story = useStory(cards.length, begun);
  const empty = begins && cards.length === 0;
  useEffect(() => {
    if (begins && variant.kind !== "replay") void writeIntroState(keyValueStore, "seen");
  }, [begins, variant.kind]);
  useEffect(() => {
    if (told || empty) onEnd("skip");
  }, [told, empty, onEnd]);
  const card = begun ? cards[story.index] : undefined;
  return { asks, begins, card, count: cards.length, story, chosen, choose };
}

type Intro = ReturnType<typeof useIntro>;
type Part = Readonly<{ variant: IntroVariant; intro: Intro }>;

/** The town behind it all, with the lantern of the splash screen where that came before. */
function Behind({ variant, intro, stage }: Part & Readonly<{ stage: StoryStage }>) {
  const { asks, begins, card, count, story } = intro;
  const { rtl } = useI18n();
  const at = card === undefined ? undefined : story.index;
  const splash = begins ? "hangs" : "stands";
  return (
    <>
      {stage.frame.framed ? (
        <TextureLayer name={isDusk(variant, begins) ? "paper" : "dusk"} />
      ) : null}
      <StoryTown
        stage={stage}
        light={townOf(variant, { begins, card: at, count })}
        from={firstLight(variant)}
        words={begins}
        step={at === undefined ? 0 : at + 1}
        lantern={variant.kind === "first" ? splash : "none"}
        mirrored={isMirrored(variant, rtl)}
        moon={hasMoon(variant, begins, rtl)}
      />
      <Greeting shown={asks} />
    </>
  );
}

/** What a person can do now: choose a language, or go to an event. */
function Actions({ variant, intro, onEnd }: Part & Readonly<{ onEnd: (ending: Ending) => void }>) {
  const { asks, card, chosen, choose, story } = intro;
  return card === undefined ? (
    <LanguageButtons shown={asks} chosen={chosen} onChoose={(next) => void choose(next)} />
  ) : (
    <WaysOn variant={variant} story={story} onEnd={onEnd} />
  );
}

/** Android's Back goes one card back; before the first one it leads out, as always. */
function useCardBack({ index, back }: StoryRun): (() => void) | undefined {
  const latest = useRef(back);
  latest.current = back;
  const steady = useCallback(() => latest.current(), []);
  return index > 0 ? steady : undefined;
}

/**
 * The first minute (FR-1798 to FR-1802, ADR-844): the lantern of the splash screen stands there, the town appears around
 * it, and one tap on a language lets the night fall. Then the story cards (four unless the platform hid some or reordered
 * them, FR-1803) light its lanterns, each with a way past it and the ways to an event. The same cards replay from
 * Settings and, once, after joining. It asks for no permission and sends nothing about the player anywhere: its one
 * request is the anonymous read of the public configuration that holds the cards' order (ADR-611).
 */
export function IntroScreen() {
  const { replay, event } = useLocalSearchParams<{ replay?: string; event?: string }>();
  const variant = useMemo(() => variantFromParams({ replay, event }), [replay, event]);
  const { top } = useSafeAreaInsets();
  const stage = storyStage(useWindowDimensions(), top);
  const { t } = useI18n();
  const onEnd = useEnding(variant);
  const intro = useIntro(variant, onEnd);
  const { asks, begins, card, count, story } = intro;
  const skip = () => onEnd("skip");
  return (
    <Moment
      tone={isDusk(variant, begins) ? "paper" : "night"}
      backdrop={<Behind variant={variant} intro={intro} stage={stage} />}
      skip={asks ? { label: t("onboarding.skip"), onPress: skip } : undefined}
      bar={
        card === undefined ? undefined : (
          <StoryBar
            count={count}
            story={story}
            onSkip={variant.kind === "joined" ? undefined : skip}
          />
        )
      }
      footer={<Actions variant={variant} intro={intro} onEnd={onEnd} />}
      onBack={useCardBack(story)}
    >
      {card === undefined ? null : <StoryCard card={card} story={story} stage={stage} />}
    </Moment>
  );
}
