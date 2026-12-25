import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode, Ref } from "react";
import { Animated, StyleSheet, View, type TextStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art } from "#src/art/Art.tsx";
import { rewardArt } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { TextRoom } from "#src/components/TextRoom.tsx";
import { nameRuns } from "#src/event/full-name.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { beat } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import { useGlide } from "#src/onboarding/use-glide.ts";
import { MOST } from "#src/story/heading.ts";
import type { Scene } from "#src/story/scene.ts";
import { StorySouvenirs } from "#src/story/StorySouvenirs.tsx";
import type { StoryPage } from "#src/story/story-pages.ts";
import type { StoryScenes } from "#src/story/story-scenes.ts";
import type { Seal } from "#src/story/StorySky.tsx";
import type { StoryView } from "#src/story/story-view.ts";
import type { Place } from "#src/story/turning.ts";
import type { Won } from "#src/story/won.ts";

/** The words of a page begin so far under the phone's own edge: the line at the top, and a little air. */
export const BEGINS = 60;

/** Where the night leaves room for words, down to the hills. */
export type Room = Readonly<{ sky: number; width: number }>;

/** How far a page comes from the side the story goes to. */
const SLIDE = 24;

function Slides({ way, children }: Readonly<{ way: Place["way"]; children: ReactNode }>) {
  const { rtl } = useI18n();
  const value = useGlide(1, beat.arrive, way === 0 ? 1 : 0);
  const from = way * (rtl ? -SLIDE : SLIDE);
  const translateX = value.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });
  return (
    <Animated.View style={{ opacity: value, transform: [{ translateX }] }}>
      {children}
    </Animated.View>
  );
}

/** What a screen reader stands on when a page has turned: it says the page and how far the story is. */
type Head = Readonly<{ head: Ref<View>; far: string }>;

/** The event, over its lit gate. The words come when the camera is nearly down. */
function Cover({
  view: { title, where },
  first,
  room,
  head,
  far,
}: Readonly<{ view: StoryView; first: boolean; room: Room }> & Head) {
  const { t } = useI18n();
  const due = useAfter(first, beat.turn);
  const shown = due || !first;
  return (
    <View
      ref={head}
      tabIndex={-1}
      accessible
      accessibilityRole="header"
      accessibilityLabel={[t("recap.title"), title, where, far].join(". ")}
      style={[s.sky, { minHeight: room.sky }]}
    >
      <Enter when={shown}>
        <AppText variant="label" style={[s.centre, s.gold]}>
          {t("recap.title")}
        </AppText>
      </Enter>
      <Enter when={shown} index={2}>
        <AppText variant="display" style={[s.centre, { writingDirection: nameRuns(title) }]}>
          {title}
        </AppText>
      </Enter>
      <Enter when={shown} index={4}>
        <AppText variant="label" muted style={s.centre}>
          {where}
        </AppText>
      </Enter>
    </View>
  );
}

/** The one line of a page about the sky, where the scene keeps a place for it, and what comes under it all. */
function InSky({
  scene: { words, under },
  heading,
  letters,
  said,
  when,
  head,
  far,
  children,
}: Readonly<{
  scene: Scene;
  heading: string;
  letters: TextStyle;
  /** All the page says, for a screen reader. */
  said: readonly string[];
  when: boolean;
  children?: ReactNode;
}> &
  Head) {
  const { top } = useSafeAreaInsets();
  return (
    <TextRoom most={MOST}>
      <View style={{ height: Math.max(0, words.from - top - BEGINS) }} />
      <View
        ref={head}
        tabIndex={-1}
        accessible
        accessibilityRole="header"
        accessibilityLabel={[...said, far].join(". ")}
        style={{ height: under.from - words.from }}
      >
        <Enter when={when}>
          <AppText variant="display" style={[s.centre, letters]}>
            {heading}
          </AppText>
        </Enter>
      </View>
      {children}
    </TextRoom>
  );
}

/** What the place has won, once it has landed. */
function Prize({
  won: { name, kind },
  when,
  first,
  wide,
}: Readonly<{ won: Won; when: boolean; first: boolean; wide: number }>) {
  const { language } = useI18n();
  const due = useAfter(when && first, beat.wait);
  return (
    <Enter when={due || !first} from={0.8} style={[s.won, { maxWidth: wide }]}>
      <Art name={rewardArt({ name: { ar: name.ar ?? "", en: name.en ?? "" }, kind })} size={40} />
      <AppText variant="label" numberOfLines={2} style={s.prize}>
        {textIn(name, language)}
      </AppText>
    </Enter>
  );
}

/** The place the player reached: its name comes once a medal has landed, and over a number at once. */
function Reached({
  view: { place },
  scenes: { place: scene },
  letters,
  place: { first },
  landed,
  won,
  head,
  far,
}: StoryWordsProps & Head) {
  if (place === null || scene === null) return null;
  const { middle, heading, said } = place;
  const there = landed || !first;
  return (
    <InSky
      scene={scene}
      heading={heading}
      letters={letters(heading)}
      said={[said]}
      when={there || middle !== "medal"}
      head={head}
      far={far}
    >
      {won === null ? null : <Prize won={won} when={there} first={first} wide={scene.under.wide} />}
    </InSky>
  );
}

/** How high the heading over the souvenirs is, with the air around it. */
const HEADING = 60;

/** What the player takes home, at the stall by the wall. */
function Souvenirs({ view, room, head, far }: Pick<StoryWordsProps, "view" | "room"> & Head) {
  const { t } = useI18n();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  return (
    <View style={[s.sky, s.collected, { minHeight: room.sky }]}>
      <View
        ref={head}
        tabIndex={-1}
        accessible
        accessibilityRole="header"
        accessibilityLabel={[t("recap.souvenirs"), far].join(". ")}
      >
        <AppText variant="title" style={s.centre}>
          {t("recap.souvenirs")}
        </AppText>
      </View>
      {me === undefined ? null : (
        <StorySouvenirs
          souvenirs={view.souvenirs}
          me={me}
          room={{ width: room.width, high: room.sky - HEADING }}
        />
      )}
    </View>
  );
}

/** The words of one page, over the night. What hangs in the sky is drawn there (`StorySky`), and said here. */
function Words(props: StoryWordsProps & Head) {
  const { page, place, view, scenes, seal, letters, room, head, far } = props;
  if (page === "cover")
    return <Cover view={view} first={place.first} room={room} head={head} far={far} />;
  if (page === "souvenirs") return <Souvenirs view={view} room={room} head={head} far={far} />;
  if (page === "place") return <Reached {...props} />;
  const { lit } = view;
  if (lit === null || scenes.lanterns === null) return null;
  return (
    <InSky
      scene={scenes.lanterns}
      heading={lit}
      letters={letters(lit)}
      said={seal === null ? [lit] : [lit, seal.name]}
      when
      head={head}
      far={far}
    />
  );
}

export type StoryWordsProps = Readonly<{
  page: StoryPage;
  place: Place;
  count: number;
  view: StoryView;
  room: Room;
  scenes: StoryScenes;
  /** The letters of a heading over the sky. */
  letters: (heading: string) => TextStyle;
  /** The evening's last quest, whose seal hangs in the sky; null for none. */
  seal: Pick<Seal, "name"> | null;
  /** The place has landed. */
  landed: boolean;
  /** The prize this place has won; null for none, and until that is known. */
  won: Won | null;
  head: Ref<View>;
}>;

export function StoryWords(props: StoryWordsProps) {
  const { t } = useI18n();
  const { page, place, count } = props;
  // The picture at the end says all of itself.
  if (page === "picture") return null;
  const far = t("onboarding.progress", { current: place.index + 1, total: count });
  return (
    <Slides key={page} way={place.way}>
      <Words {...props} far={far} />
    </Slides>
  );
}

const s = StyleSheet.create({
  sky: { alignItems: "center", justifyContent: "center", gap: 14, paddingVertical: 12 },
  collected: { paddingTop: 2 },
  centre: { textAlign: "center" },
  gold: { color: c.gold },
  won: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
    paddingStart: 10,
    paddingEnd: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: `${c.gold}66`,
    backgroundColor: "#0B1A12D9",
  },
  prize: { flexShrink: 1 },
});
