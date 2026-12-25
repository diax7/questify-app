import type { EventRecap } from "@questify/shared";
import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { StyleSheet, View, useWindowDimensions, type Animated } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { questArt } from "#src/art/meaning.ts";
import { Moment } from "#src/components/Moment.tsx";
import { useBottomEdge } from "#src/components/PageBody.tsx";
import { useWordScale } from "#src/components/TextRoom.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Confetti } from "#src/motion/Confetti.tsx";
import { lookAt } from "#src/platform/look-at.ts";
import { MOST, headingIn } from "#src/story/heading.ts";
import type { LastQuest } from "#src/story/last-quest.ts";
import { heightOf, liesAt, nightStage, storyViews } from "#src/story/night-stage.ts";
import { postedPicture, type Drawn } from "#src/story/picture.ts";
import { PostedPicture } from "#src/story/PostedPicture.tsx";
import { HILLS } from "#src/story/sky.ts";
import { StoryFoot } from "#src/story/StoryFoot.tsx";
import { StoryNight } from "#src/story/StoryNight.tsx";
import { storyPages, type StoryPage } from "#src/story/story-pages.ts";
import { storyScenes, type StoryScenes } from "#src/story/story-scenes.ts";
import { StorySky, type Seal } from "#src/story/StorySky.tsx";
import { StoryTop } from "#src/story/StoryTop.tsx";
import { storyView, type StoryView } from "#src/story/story-view.ts";
import { BEGINS, StoryWords } from "#src/story/StoryWords.tsx";
import type { Place } from "#src/story/turning.ts";
import { TurnsByHand } from "#src/story/TurnsByHand.tsx";
import { useCamera } from "#src/story/use-camera.ts";
import { useSharePicture } from "#src/story/use-share-picture.ts";
import { useTurning } from "#src/story/use-turning.ts";
import type { Won } from "#src/story/won.ts";

/** In units of the painting: where the sky ends over the stall, because the painted lanterns climb higher there. */
const OVER_STALL = 412;
/** The page's own air on both sides. */
const SIDES = 48;

type Told = Readonly<{
  /** The evening in words; null while there is nothing to tell. */
  view: StoryView | null;
  /** The same as the picture that is posted. */
  parts: readonly Drawn[];
  quests: number;
  pages: readonly StoryPage[];
}>;

/** Before there is a story the camera looks at the night, and knows the way to the gate. */
const NOTHING: Told = { view: null, parts: [], quests: 0, pages: ["cover"] };

function useTold(recap: EventRecap | null): Told {
  const { t, language, rtl } = useI18n();
  return useMemo(() => {
    if (recap === null) return NOTHING;
    const view = storyView(recap, language, t);
    const parts = postedPicture(view.picture, rtl);
    return { view, parts, quests: recap.questsDone, pages: storyPages(recap) };
  }, [recap, language, rtl, t]);
}

/** What was known when it began to matter stays: an answer that comes later moves nothing under a person's eyes. */
function useKept<T>(value: T, matters: boolean): T {
  const [kept, setKept] = useState(value);
  if (!matters && kept !== value) setKept(value);
  return matters ? kept : value;
}

/** The seal of the evening's last quest, as far as it is known when the lanterns set out for it. */
function useSeal(last: LastQuest | null, away: boolean): Seal | null {
  const { language } = useI18n();
  const kept = useKept(last, away);
  return useMemo(
    () =>
      kept === null ? null : { art: questArt(kept.type).seal, name: textIn(kept.title, language) },
    [kept, language],
  );
}

/** The night for this window: where the camera is, what of it the page leaves to its words, and what hangs in its sky. */
function useNight({ view, quests, pages }: Told, index: number, sealed: boolean) {
  const { width, height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const { rtl } = useI18n();
  const bottom = useBottomEdge();
  const scale = Math.min(MOST, useWordScale());
  const place = view?.place ?? null;
  return useMemo(() => {
    const stage = nightStage({ width, height });
    const { night, on, framed } = storyViews(stage, pages, { top, bottom });
    const ends = pages[index] === "souvenirs" ? OVER_STALL : HILLS;
    const letters = (heading: string) => headingIn(stage.frame.width, heading, scale);
    const words = letters("").lineHeight * scale;
    return {
      stage,
      views: [night, ...on],
      room: {
        sky: heightOf(stage, on[index] ?? night, ends) - top - BEGINS,
        width: stage.frame.width - SIDES,
      },
      lies: liesAt(stage, framed),
      scenes: storyScenes(stage, night, { top, lit: quests, sealed, place, words, rtl }),
      letters,
      scale,
    };
  }, [width, height, top, bottom, rtl, scale, pages, index, quests, sealed, place]);
}

/** The part a screen reader goes to when a page has turned. */
function useHead({ index, way }: Pick<Place, "index" | "way">) {
  const head = useRef<View>(null);
  useEffect(() => {
    if (way !== 0) lookAt(head.current);
  }, [index, way]);
  return head;
}

/** What lies behind the words: the night and its sky, and at the end the picture in it. */
function Behind({
  night: { stage, views, lies, scenes, scale },
  told: { view, parts },
  page,
  first,
  seal,
  at,
  onLand,
  head,
  card,
}: Readonly<{
  night: ReturnType<typeof useNight>;
  told: Told;
  page: StoryPage;
  first: boolean;
  seal: Seal | null;
  at: Animated.Value;
  onLand: () => void;
  head: Ref<View>;
  card: Ref<View>;
}>) {
  const ends = page === "picture";
  if (view === null) return <StoryNight stage={stage} views={views} at={at} whole={false} />;
  const { place, summary } = view;
  const sky = { page, first, scenes, place, seal, scale, onLand };
  return (
    <StoryNight
      stage={stage}
      views={views}
      at={at}
      whole={ends}
      sky={<StorySky unit={stage.unit} {...sky} />}
    >
      <PostedPicture
        parts={parts}
        lies={lies}
        corner={(stage.corner * lies.width) / stage.box.width}
        shown={ends}
        said={summary}
        head={ends ? head : null}
        card={card}
      />
    </StoryNight>
  );
}

/** Paper falls around the words of one of the first three places, once its medal has landed. */
function Paper({
  view,
  scenes: { place: scene },
  landed,
}: Readonly<{ view: StoryView | null; scenes: StoryScenes; landed: boolean }>) {
  const falls = landed && view?.place?.middle === "medal";
  return <Confetti cue={falls ? 1 : undefined} around={scene?.words.to ?? 0} />;
}

/**
 * A player's own evening, told like a film (ADR-844, FR-752): the camera comes down to the lit gate, the lanterns they lit
 * go up from it to the seal of the last quest and on to the place they reached, their souvenirs lie at the stall, and at
 * the end it draws back until the whole night is one picture to post. Nothing runs by itself: a swipe, a tap at the side
 * or the button goes on.
 */
export function Story({
  recap,
  won,
  last,
  instead,
  onLeave,
}: Readonly<{
  /** Null while there is nothing to tell. */
  recap: EventRecap | null;
  /** What the player's place has won, and the last quest they did; both may still be on their way. */
  won: Won | null;
  last: LastQuest | null;
  /** What stands in the night until then: that it loads, that it failed, or why there is no story. */
  instead: ReactNode;
  /** Keep it steady with `useCallback`. */
  onLeave: () => void;
}>) {
  const told = useTold(recap);
  const { view, parts, pages } = told;
  const count = pages.length;
  const { turn, tap, back, swipe, ...place } = useTurning(count, onLeave);
  const { index, first, furthest } = place;
  const page = pages[index] ?? "cover";
  const seal = useSeal(last, furthest > 0);
  const night = useNight(told, index, seal !== null);
  const at = useCamera(view === null ? -1 : index);
  const [landed, setLanded] = useState(false);
  const head = useHead(place);
  const card = useRef<View>(null);
  const ends = page === "picture";
  const shared = useSharePicture(recap, { view: card, parts }, ends);
  const { stage, room, scenes, letters } = night;
  const { y: under } = stage.frame;
  return (
    <View style={s.fill}>
      <Moment
        tone="night"
        onBack={back}
        backdrop={
          <Behind
            night={night}
            told={told}
            page={page}
            first={first}
            seal={seal}
            at={at}
            onLand={() => setLanded(true)}
            head={head}
            card={card}
          />
        }
        bar={
          <StoryTop
            index={index}
            count={view === null ? 0 : count}
            under={under}
            onClose={onLeave}
          />
        }
        footer={
          view === null ? undefined : (
            <StoryFoot ends={ends} under={under} shared={shared} onNext={() => turn(1)} />
          )
        }
      >
        {view === null ? (
          instead
        ) : (
          <TurnsByHand swipe={swipe} first={index === 0} last={ends} tap={tap}>
            <StoryWords
              page={page}
              place={place}
              count={count}
              view={view}
              room={room}
              scenes={scenes}
              letters={letters}
              seal={seal}
              landed={landed}
              won={won}
              head={head}
            />
          </TurnsByHand>
        )}
      </Moment>
      <Paper view={view} scenes={scenes} landed={landed} />
    </View>
  );
}

const s = StyleSheet.create({ fill: { flex: 1 } });
