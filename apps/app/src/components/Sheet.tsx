import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from "react-native";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { PageBody } from "#src/components/PageBody.tsx";
import { TextureLayer } from "#src/components/Realm.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { SheetContext, sheetFalls, sheetOpened } from "#src/components/sheet-count.ts";
import { OnTone, type Tone } from "#src/components/Tone.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { beat, nativeDriver } from "#src/motion/timing.ts";
import { usePresence } from "#src/motion/use-presence.ts";

type Inside = Readonly<{
  /** Said when the sheet opens, and drawn at its top unless it is `compact`. */
  title: string;
  onClose: () => void;
  /** Other words for closing, as quiet words at the bottom: "Not now", "Keep it". The round one is there as well. */
  closeLabel?: string | undefined;
  /** The content shows the title itself. */
  compact?: boolean;
  /** What stands at the start of the head when it is `compact`: what can be spent, above something with a price. */
  lead?: ReactNode;
  /** The whole height, for content as long as a page. */
  page?: boolean;
  /**
   * The whole height and nothing drawn but the frame: the content brings its own way out and keeps clear of the phone's
   * edges itself. Android's Back still calls `onClose`.
   */
  bare?: boolean;
  /** A request runs: the sheet stays until it is answered. */
  busy?: boolean;
  /** The button in the footer is the only way on: no round one, and the shade and Back do nothing. */
  only?: boolean;
  /** The main action, always in reach under what scrolls. */
  footer?: ReactNode;
  tone?: Tone;
  /** A picture that stands on its upper edge, for a card that comes by itself: what it is, seen before it is read. */
  crest?: ArtName | undefined;
  children?: ReactNode;
}>;

/**
 * A sheet over a page. One frame that never changes its shape: the title, the round close button at the end of its line,
 * what scrolls, and the action that stays. Keep it mounted and turn `visible`: it rises, and when it falls it still shows
 * what it last held. While it is on the screen it counts as open, so nothing opens by itself over it. The shade, the
 * close button and Android's Back all do the same.
 */
export function Sheet({ visible, ...given }: Inside & Readonly<{ visible: boolean }>) {
  const last = useRef<Inside>(given);
  if (visible) last.current = given;
  const { title, onClose, busy, only } = last.current;
  // A screen stays mounted under the game, QR and scanner routes. Its sheet must not cover the new screen: it is out of
  // sight there, and when its own comes back it stands as before, or is gone if it was closed meanwhile.
  const focused = useIsFocused();
  const rise = useRise(visible, focused);
  const there = rise.there && focused;
  const falls = there && !visible;
  useEffect(() => (there ? sheetOpened() : undefined), [there]);
  useEffect(() => (falls ? sheetFalls() : undefined), [falls]);
  const leave = visible && busy !== true && only !== true ? onClose : () => undefined;
  return (
    <Modal
      visible={there}
      accessibilityLabel={title}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={leave}
    >
      <KeyboardAvoidingView behavior="padding" style={s.fill}>
        <Animated.View style={[s.shade, { opacity: rise.value }]}>
          {/* A tap here closes the sheet; its own button is the one stop for a screen reader. */}
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            onPress={leave}
            style={s.fill}
          />
        </Animated.View>
        <SheetContext.Provider value>
          <Frame {...last.current} rise={rise} leave={leave} />
        </SheetContext.Provider>
      </KeyboardAvoidingView>
    </Modal>
  );
}

type Rise = Readonly<{
  there: boolean;
  value: Animated.Value;
  /** How far below its place it starts. */
  travel: number;
  measure: (event: LayoutChangeEvent) => void;
}>;

/** It comes up by its own height, which is known once it has been laid out below the edge of the screen. */
function useRise(open: boolean, seen: boolean): Rise {
  const { height } = useWindowDimensions();
  const [own, setOwn] = useState<number>();
  const { drawn, value } = usePresence(open && own !== undefined, {
    rise: beat.reveal,
    native: nativeDriver,
    seen,
  });
  const there = open || drawn;
  if (!there && own !== undefined) setOwn(undefined);
  const measure = ({ nativeEvent }: LayoutChangeEvent) => setOwn(nativeEvent.layout.height);
  return { there, value, travel: own ?? height, measure };
}

/** At the bottom of a phone; in the middle of anything larger. */
function useFrame({ page, bare }: Inside) {
  const { top } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const floating = width >= 640 && height >= 520;
  if (floating) {
    const tall = [s.bare, { height: Math.min(760, height - 48) }];
    return { floating, room: s.middle, shape: [s.floating, bare === true && tall] };
  }
  if (bare === true) return { floating, room: null, shape: [s.whole, s.bare] };
  if (page === true) return { floating, room: null, shape: [s.whole, { paddingTop: top + 10 }] };
  return { floating, room: { paddingTop: top + 12 }, shape: s.bottom };
}

/** From below the edge of a phone, with what stands `above` it; in the middle of a large screen a few steps, fading in. */
const moved = ({ value, travel }: Rise, floating: boolean, above: number) => ({
  opacity: floating ? value : 1,
  transform: [
    {
      translateY: value.interpolate({
        inputRange: [0, 1],
        outputRange: [floating ? 36 : travel + above, 0],
      }),
    },
  ],
});

/** A sheet of the whole height lies behind the phone's own signs: they are for it then, and no longer for the page under it. */
function Signs({ reaches, night }: Readonly<{ reaches: boolean; night: boolean }>) {
  return reaches ? <StatusBar style={night ? "light" : "dark"} /> : null;
}

type Way = Readonly<{ leave: () => void }>;

function Frame({ rise, leave, ...inside }: Inside & Way & Readonly<{ rise: Rise }>) {
  const { tone = "paper", crest } = inside;
  const { floating, room, shape } = useFrame(inside);
  const night = tone === "night";
  const move = moved(rise, floating, crest === undefined ? 0 : CREST - CREST_INSIDE);
  return (
    <View pointerEvents="box-none" style={[s.room, room]}>
      <Signs reaches={room === null} night={night} />
      {crest === undefined ? null : (
        <Animated.View pointerEvents="none" style={[s.crest, move]}>
          <Art name={crest} size={CREST} />
        </Animated.View>
      )}
      <Animated.View onLayout={rise.measure} style={[s.sheet, night && s.night, shape, move]}>
        <TextureLayer name={night ? "dusk" : "paper"} opacity={0.8} />
        <OnTone tone={tone}>
          {inside.bare === true ? (
            inside.children
          ) : (
            <Held {...inside} leave={leave} floating={floating} />
          )}
        </OnTone>
      </Animated.View>
    </View>
  );
}

function Held({ leave, floating, ...inside }: Inside & Way & Readonly<{ floating: boolean }>) {
  const { t } = useI18n();
  const { bottom } = useSafeAreaInsets();
  return (
    <>
      <View style={s.head}>
        <View style={[s.fill, inside.compact === true && s.lead]}>
          {inside.compact === true ? (
            inside.lead
          ) : (
            <AppText
              variant="title"
              accessibilityRole="header"
              numberOfLines={3}
              maxFontSizeMultiplier={1.6}
            >
              {inside.title}
            </AppText>
          )}
        </View>
        {inside.only === true ? null : (
          <RoundButton
            icon="close"
            label={t("common.close")}
            disabled={inside.busy === true}
            onPress={leave}
          />
        )}
      </View>
      <PageBody
        scroll
        hugs={inside.page !== true || floating}
        sides={SIDE}
        edge={floating ? 0 : bottom}
        footer={footOf(inside, leave)}
      >
        {inside.children}
      </PageBody>
    </>
  );
}

/** The action that stays, and under it the other words for closing. */
function footOf({ footer, closeLabel, busy }: Inside, leave: () => void): ReactNode {
  if (closeLabel === undefined) return footer;
  return (
    <>
      {footer}
      <Button kind="text" label={closeLabel} disabled={busy === true} onPress={leave} />
    </>
  );
}

const SIDE = 18;
/** The picture on the edge, and how much of it reaches into the sheet. */
const CREST = 116;
const CREST_INSIDE = 50;

const s = StyleSheet.create({
  fill: { flex: 1 },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: "#35251799" },
  room: { flex: 1, justifyContent: "flex-end", alignItems: "center" },
  middle: { justifyContent: "center", padding: 24 },
  crest: { zIndex: 1, marginBottom: -CREST_INSIDE },
  sheet: {
    width: "100%",
    maxWidth: 600,
    flexShrink: 1,
    gap: 8,
    paddingTop: 14,
    paddingHorizontal: SIDE,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.paper,
    boxShadow: "0 6px 24px #17080180",
    overflow: "hidden",
  },
  night: { backgroundColor: c.night, borderColor: c.gold },
  bottom: { borderBottomWidth: 0, borderTopStartRadius: 26, borderTopEndRadius: 26 },
  whole: { flex: 1, borderWidth: 0 },
  floating: { borderRadius: 26 },
  bare: { gap: 0, paddingTop: 0, paddingHorizontal: 0 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  lead: { alignItems: "flex-start" },
});
