import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, StyleSheet, View, type LayoutChangeEvent, type TextStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Guide } from "#src/art/Guide.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Moment } from "#src/components/Moment.tsx";
import { TextRoom, useWordScale } from "#src/components/TextRoom.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { nameRuns } from "#src/event/full-name.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Confetti } from "#src/motion/Confetti.tsx";
import { EndsOnTap } from "#src/motion/EndsOnTap.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { beat } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { lookAt } from "#src/platform/look-at.ts";
import { sounds } from "#src/platform/sound.ts";
import { Finish } from "#src/story/Finish.tsx";
import type { Size } from "#src/story/finish-view.ts";
import { MOST, headingIn } from "#src/story/heading.ts";
import { Landing } from "#src/story/Landing.tsx";
import { besideOf } from "#src/story/scene.ts";
import { Rising, SkyLights } from "#src/story/SkyLights.tsx";
import { winnersNight, type WinnersNight } from "#src/story/winners-night.ts";
import { throwsPaper, togetherSaid, winnersView, type WinnersView } from "#src/story/winners.ts";

/** The page begins so far under the phone's own edge, and the button stands so far over the lower one. */
const BEGINS = 4;
const FOOT = 66;
/** The fennec, who stands on the wall. */
const GUIDE = { most: 150, share: 0.19 } as const;
/** The event's name under the heading. */
const NAME = { size: 16, line: 24, letter: 8.4 } as const;

type WinnersProps = Readonly<{
  /** The player's own place; null for somebody who has none among those that were announced. */
  place: number | null;
  /** How many lanterns the player lit; null while that is still on its way. */
  lit: number | null;
  /** How many quests everybody in the event did; null while that is not known. */
  together: number | null;
  /** The event. */
  name: string;
  /** Where all of them can be seen; without it there is only the way back. */
  onRanking: (() => void) | null;
  onClose: () => void;
}>;

/** What lands comes with its own sound; without that the lanterns ring like a stage that is done. */
function useNews(due: boolean, lands: boolean): void {
  useEffect(() => {
    if (!due || lands) return;
    sounds.cue("level");
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  }, [due, lands]);
}

/**
 * The letters of the heading, and how high it is together with the lines under it: the event's name, and what everybody
 * did. That one may come later, so its place is always kept.
 */
function useLetters({ width }: Size, heading: string, under: readonly (string | null)[]) {
  const scale = Math.min(MOST, useWordScale());
  const letters = headingIn(width, heading, scale);
  const linesOf = (text: string) =>
    Array.from(text).length * NAME.letter * scale > width - 48 ? 2 : 1;
  const lines = under.reduce((sum, text) => sum + linesOf(text ?? ""), 0);
  return { letters, words: (letters.lineHeight + lines * NAME.line) * scale };
}

/** The one heading, and under it the event's name and what everybody in it did. */
function Words({
  view: { heading, said },
  name,
  everybody,
  letters,
  when,
}: Readonly<{
  view: WinnersView;
  name: string;
  everybody: string | null;
  letters: TextStyle;
  when: boolean;
}>) {
  const head = useRef<View>(null);
  useEffect(() => {
    const timer = setTimeout(() => lookAt(head.current), beat.wait);
    return () => clearTimeout(timer);
  }, [said]);
  return (
    <View
      ref={head}
      accessible
      accessibilityRole="header"
      accessibilityLabel={[said, name, everybody].filter((text) => text !== null).join(". ")}
      tabIndex={-1}
    >
      <Enter when={when}>
        <AppText variant="display" style={[s.heading, letters]}>
          {heading}
        </AppText>
      </Enter>
      <Enter when={when} index={3}>
        <AppText
          variant="label"
          muted
          numberOfLines={2}
          style={[s.name, { writingDirection: nameRuns(name) }]}
        >
          {name}
        </AppText>
      </Enter>
      {everybody === null ? null : (
        <Enter when={when} index={5}>
          <AppText variant="label" numberOfLines={2} style={s.name}>
            {everybody}
          </AppText>
        </Enter>
      )}
    </View>
  );
}

/** The sky over the town: the light and the lanterns that rise from its gate, and what lands between them. */
function Sky({
  night: { stage, view, ...scene },
  told: { middle, art, number },
  up,
  due,
  onLand,
}: Readonly<{
  night: WinnersNight;
  told: WinnersView;
  up: boolean;
  due: boolean;
  onLand: () => void;
}>) {
  const [still] = useState(() => new Animated.Value(0));
  const views = useMemo(() => [view, view], [view]);
  const { unit } = stage;
  const lasts = middle === "medal" ? beat.turn : beat.dusk;
  const lands = middle === "medal" || middle === "number";
  const { lead, middle: spot } = scene;
  return (
    <Finish stage={stage} views={views} at={still}>
      <SkyLights scene={scene} unit={unit} up={up} lasts={lasts} />
      {lead === null ? null : <Rising light={lead} shine={0.8} unit={unit} up={up} lasts={lasts} />}
      {due && lands ? (
        <Landing art={art} number={number} spot={spot} unit={unit} onLand={onLand} />
      ) : null}
    </Finish>
  );
}

/** Where everything is, and how far the scene has come. It begins once it knows what it has to say. */
function useScene(
  size: Size,
  { place, lit, together, name }: Omit<WinnersProps, "onRanking" | "onClose">,
) {
  const { t, language, rtl } = useI18n();
  const { top } = useSafeAreaInsets();
  const known = lit ?? 0;
  const told = useMemo(() => winnersView(place, known, language, t), [place, known, language, t]);
  const { middle, number, heading } = told;
  const everybody = togetherSaid(together, language, t);
  const { letters, words } = useLetters(size, heading, [name, everybody]);
  const beside = besideOf(number);
  const night = useMemo(
    () => winnersNight({ size, top, middle, lit: known, words, beside, rtl }),
    [size, top, middle, known, words, beside, rtl],
  );
  const up = middle === "medal" || lit !== null;
  // The first lantern has gone all the way up by then, and what lands finds its light there.
  const climbs = middle === "number" || middle === "lantern";
  const due = useAfter(up, climbs ? beat.press + beat.dusk : beat.turn + beat.reveal);
  const [landed, setLanded] = useState(false);
  const lands = middle === "medal" || middle === "number";
  useNews(due, lands);
  return { told, everybody, night, letters, up, due, there: lands ? landed : due, setLanded };
}

function Playing({ size, onClose, onRanking, ...who }: WinnersProps & Readonly<{ size: Size }>) {
  const { t } = useI18n();
  const { celebration } = useEvent().layout.looks;
  const { top, bottom } = useSafeAreaInsets();
  const { told, everybody, night, letters, up, due, there, setLanded } = useScene(size, who);
  const { words, middle, stage } = night;
  const guide = Math.min(GUIDE.most, size.height * GUIDE.share);
  const goes = who.place === null && onRanking !== null;
  return (
    <View style={s.fill}>
      <Moment
        tone="night"
        onBack={onClose}
        bar={null}
        from={0}
        backdrop={
          <>
            <Sky night={night} told={told} up={up} due={due} onLand={() => setLanded(true)} />
            <Enter when={there} rise={guide / 3} style={[s.guide, { bottom: bottom + FOOT }]}>
              <Guide pose="cheer" size={guide} />
            </Enter>
          </>
        }
        footer={
          <Button
            label={t(goes ? "town.seeWinners" : "finale.celebrate.close")}
            onPress={goes ? onRanking : onClose}
          />
        }
      >
        <View style={s.page}>
          <View style={{ height: Math.max(0, words.from - top - BEGINS) }} />
          {up ? (
            <Words
              view={told}
              name={who.name}
              everybody={everybody}
              letters={letters}
              when={there}
            />
          ) : null}
        </View>
      </Moment>
      <Confetti
        cue={there && throwsPaper(celebration, who.place) ? 1 : undefined}
        around={Math.max(words.to, words.from + (middle.size * stage.unit) / 2)}
      />
    </View>
  );
}

/**
 * The end of an event (FR-407, ADR-844), the biggest celebration the app has, over the night of the story, which stands
 * still: light and lanterns rise from the lit gate, over the first three to an arch in which their medal lands, and for
 * everybody else along the trail of their own evening, to their place or to the last lantern they lit. It names nobody. It
 * plays by itself, and a touch takes it to its end.
 */
export function Winners(props: WinnersProps) {
  const [size, setSize] = useState<Size | null>(null);
  const measure = ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
    setSize({ width: layout.width, height: layout.height });
  return (
    <EndsOnTap>
      <TextRoom most={MOST}>
        <View onLayout={measure} style={s.fill}>
          {size === null ? null : <Playing size={size} {...props} />}
        </View>
      </TextRoom>
    </EndsOnTap>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexGrow: 1 },
  heading: { textAlign: "center", color: c.cream },
  name: { textAlign: "center", fontSize: NAME.size, lineHeight: NAME.line },
  guide: { position: "absolute", start: 6 },
});
