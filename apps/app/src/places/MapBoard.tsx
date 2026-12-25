import { EXPEDITION as c, formatNumber, type MemberMap } from "@questify/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Platform, StyleSheet, View, type ViewStyle } from "react-native";
import { Painted } from "#src/art/Painted.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Failed } from "#src/components/StateView.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { OrganizerImage } from "#src/event/OrganizerImage.tsx";
import { Directed } from "#src/i18n/Directed.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import {
  apartFrom,
  pictureIn,
  pointOf,
  type Box,
  type Group,
  type Lettering,
} from "#src/places/board.ts";
import { isLow, isSmall, layOut, type Laid } from "#src/places/lay-out.ts";
import { CLOSEST, type Size } from "#src/places/lens.ts";
import { Paper } from "#src/places/Paper.tsx";
import { Pin, Ring } from "#src/places/Pin.tsx";
import type { Spot } from "#src/places/spots.ts";
import { useLens, type Looking } from "#src/places/use-lens.ts";

/** Pins drop onto the map in this many groups at most. */
const WAVES = 8;

/** The pins fall onto the map one group after the other, once: what comes later is simply there. */
function useDrop(): readonly Animated.Value[] {
  const still = useReduceMotion();
  const [waves] = useState(() => Array.from({ length: WAVES }, () => new Animated.Value(0)));
  useEffect(() => {
    if (still === undefined) return undefined;
    if (still) {
      for (const wave of waves) wave.setValue(1);
      return undefined;
    }
    const run = Animated.stagger(
      beat.stagger,
      waves.map((wave) =>
        Animated.timing(wave, {
          toValue: 1,
          duration: beat.arrive,
          easing: ease.settle,
          useNativeDriver: nativeDriver,
          isInteraction: false,
        }),
      ),
    );
    run.start();
    // A map that is left while they fall has all of them when one comes back.
    return () => {
      run.stop();
      for (const wave of waves) wave.setValue(1);
    };
  }, [still, waves]);
  return waves;
}

/** A browser scrolls the page with one finger on a whole map, and leaves the finger to one that is closer. */
const inBrowser = (zoom: number): ViewStyle =>
  (Platform.OS === "web"
    ? {
        touchAction: zoom > 1 ? "none" : "pan-y",
        cursor: zoom > 1 ? "grab" : "auto",
        // What is only hidden a browser still scrolls to, for the key that goes from pin to pin.
        overflow: "clip",
      }
    : {}) as ViewStyle;

/** The names of places, lettered on the paper where they have room. */
function Names({
  letters,
  zoom,
  upright,
}: Readonly<{
  letters: readonly Lettering[];
  zoom: number;
  upright: Looking["upright"];
}>) {
  return (
    <>
      {letters.map(({ id, name, box, lines }) => {
        const middle = { x: (box.x + box.width / 2) / zoom, y: (box.y + box.height / 2) / zoom };
        return (
          <Animated.View
            key={id}
            pointerEvents="none"
            aria-hidden
            style={[
              s.name,
              {
                left: middle.x - box.width / 2,
                top: middle.y - box.height / 2,
                width: box.width,
                height: box.height,
                transform: [{ scale: upright }],
              },
            ]}
          >
            <AppText
              variant="label"
              numberOfLines={lines}
              maxFontSizeMultiplier={1}
              style={s.letters}
            >
              {name}
            </AppText>
          </Animated.View>
        );
      })}
    </>
  );
}

const ONE = new Animated.Value(1);

/** The pins, and the rings of those that would hide each other. */
function Standing({
  laid: { groups },
  spots,
  chosen,
  zoom,
  upright,
  onChoose,
  onOpen,
  onFocus,
}: Pick<BoardProps, "spots" | "chosen" | "onChoose"> &
  Readonly<{
    laid: Laid;
    zoom: number;
    upright: Looking["upright"];
    onOpen: (group: Group<Spot>) => void;
    onFocus: (spot: Spot) => void;
  }>) {
  const { t, language } = useI18n();
  const waves = useDrop();
  return groups.map((group, index) => {
    const { key, items, at } = group;
    const [spot, ...others] = items;
    if (spot === undefined) return null;
    const stands = {
      at: { x: at.x / zoom, y: at.y / zoom },
      upright,
      dropped: waves[Math.floor((index * WAVES) / groups.length)] ?? ONE,
    };
    if (others.length === 0)
      return (
        <Pin
          key={spot.id}
          spot={spot}
          small={isSmall(spot, spots.length)}
          chosen={spot.id === chosen}
          low={isLow(at)}
          onPress={onChoose}
          onFocus={onFocus}
          {...stands}
        />
      );
    const count = formatNumber(items.length, language);
    return (
      <Ring
        key={key}
        count={count}
        label={t("souk.placeCount", { count })}
        onPress={() => onOpen(group)}
        {...stands}
      />
    );
  });
}

export type BoardProps = Readonly<{
  eventId: string;
  map: MemberMap;
  spots: readonly Spot[];
  chosen: string | undefined;
  onChoose: (spot: Spot) => void;
  /** Pins that lie on one spot, however close one looks. */
  onSame: (spots: readonly Spot[]) => void;
  size: Size;
  /** A finger is on a map that moves under it: the page around it keeps still. */
  onHold: (held: boolean) => void;
}>;

/** The map with its own hands: `look` for the buttons under it. */
export function useBoard({
  map,
  spots,
  chosen,
  size,
}: Pick<BoardProps, "map" | "spots" | "chosen" | "size">) {
  const frame = useRef<View>(null);
  const look = useLens(size, frame);
  const print = usePrint();
  const picture = useMemo(() => pictureIn(map.image ?? undefined, size), [map.image, size]);
  const { reveal } = look;
  const show = useCallback((spot: Spot) => reveal(pointOf(spot, picture)), [reveal, picture]);
  const place = spots.find(({ id }) => id === chosen);
  const at = place === undefined ? undefined : pointOf(place, picture);
  const x = at?.x;
  const y = at?.y;
  // One that is chosen in the list, or by a link, comes into the window.
  useEffect(() => {
    if (chosen !== undefined && x !== undefined && y !== undefined) reveal({ x, y });
  }, [chosen, x, y, reveal]);
  return { frame, look, picture, show, print };
}

/** Whether the picture could be had, and a way to ask for it once more. */
function usePrint() {
  const [lost, setLost] = useState(false);
  const [turn, setTurn] = useState(0);
  const again = useCallback(() => setTurn((last) => last + 1), []);
  return { lost, setLost, turn, again };
}

/** Stands where the picture could not be had, and says so to the board for as long as it does. */
function Missing({ tell }: Readonly<{ tell: (lost: boolean) => void }>) {
  useEffect(() => {
    tell(true);
    return () => tell(false);
  }, [tell]);
  return null;
}

/** The organizer's picture, printed on the paper. */
function Print({
  eventId,
  map,
  picture: { x, y, width, height },
  tell,
}: Pick<BoardProps, "eventId" | "map"> &
  Readonly<{ picture: Box; tell: (lost: boolean) => void }>) {
  const { t, language } = useI18n();
  return (
    <OrganizerImage
      eventId={eventId}
      imageId={map.image?.id}
      label={t("mapsView.board", { name: textIn(map.name, language) })}
      resizeMode="stretch"
      fallback={<Missing tell={tell} />}
      style={[s.picture, { left: x, top: y, width, height }]}
    />
  );
}

/** So high is the paper at least when it has to say that its picture is missing. */
const SAYS = 268;

/** The organizer's picture printed on old paper, with a pin for everything that is somewhere. Left stays left in Arabic. */
export function MapBoard({
  eventId,
  map,
  spots,
  chosen,
  onChoose,
  onSame,
  size,
  onHold,
  frame,
  look,
  picture,
  show,
  print: { lost, setLost, turn, again },
}: BoardProps & ReturnType<typeof useBoard>) {
  const { t } = useI18n();
  const { lens, moving, upright, hands, bring } = look;
  const { zoom } = lens;
  const here = t("mapsView.here");
  const laid = useMemo(
    () => layOut(spots, { chosen, picture, zoom, here }),
    [spots, chosen, picture, zoom, here],
  );
  const sheet = lost ? { ...size, height: Math.max(size.height, SAYS) } : size;
  const { letters, markers } = laid;
  const onOpen = useCallback(
    ({ items, at }: Group<Spot>) => {
      const own = markers.filter(({ item }) => items.includes(item));
      const by = apartFrom(own, CLOSEST / zoom);
      if (by === null) onSame(items);
      else bring({ x: at.x / zoom, y: at.y / zoom }, zoom * by);
    },
    [markers, zoom, bring, onSame],
  );
  const holds = (event: Readonly<{ nativeEvent: Readonly<{ touches: readonly unknown[] }> }>) =>
    onHold(zoom > 1 || event.nativeEvent.touches.length > 1);
  const lets = () => onHold(false);
  return (
    <Paper size={sheet}>
      <Directed direction="ltr">
        <View
          ref={frame}
          collapsable={false}
          {...hands}
          onTouchStart={holds}
          onTouchEnd={lets}
          onTouchCancel={lets}
          style={[s.window, sheet, inBrowser(zoom)]}
        >
          <OnTone tone="paper">
            <Animated.View
              style={[
                s.content,
                sheet,
                {
                  transform: [
                    { translateX: moving.x },
                    { translateY: moving.y },
                    { scale: moving.zoom },
                  ],
                },
              ]}
            >
              <Painted name="paper-plan" mode="cover" style={StyleSheet.absoluteFill} />
              <Print key={turn} {...{ eventId, map, picture }} tell={setLost} />
              <View pointerEvents="none" style={s.aged} />
              {lost ? null : (
                <>
                  <Names letters={letters} zoom={zoom} upright={upright} />
                  <Standing
                    laid={laid}
                    {...{ spots, chosen, zoom, upright, onChoose, onOpen }}
                    onFocus={show}
                  />
                </>
              )}
            </Animated.View>
          </OnTone>
        </View>
      </Directed>
      {lost ? (
        <View style={s.lost}>
          <OnTone tone="paper">
            <Failed size="section" busy={false} onRetry={again} />
          </OnTone>
        </View>
      ) : null}
    </Paper>
  );
}

const s = StyleSheet.create({
  window: {
    overflow: "hidden",
    borderRadius: 2,
    backgroundColor: c.page,
  },
  content: { position: "absolute", left: 0, top: 0, transformOrigin: "0 0" },
  picture: { position: "absolute" },
  lost: { ...StyleSheet.absoluteFill, justifyContent: "center", paddingHorizontal: 22 },
  // The print has aged with the paper: a warm tone, and darker towards the edges.
  aged: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#F2CF8C1F",
    boxShadow: "inset 0 0 26px #7A4B1773",
  },
  name: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 5,
    backgroundColor: "#FFF6DFE0",
  },
  letters: { fontSize: 11, lineHeight: 15, color: "#4A2F18", textAlign: "center" },
});
