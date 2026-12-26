import { EXPEDITION as c } from "@questify/shared";
import { useIsFocused } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Animated,
  Image,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Pull } from "#src/api/use-fresh.ts";
import { ART } from "#src/art/registry.ts";
import { pullControl } from "#src/components/pull-control.tsx";
import { scrollTo } from "#src/components/scroll-to.ts";
import { useFieldInView } from "#src/components/use-field-in-view.ts";
import { InFrontContext, useReduceMotion } from "#src/motion/settings.ts";
import { nativeDriver } from "#src/motion/timing.ts";
import { usePresence } from "#src/motion/use-presence.ts";

const DockContext = createContext<number | null>(null);

/**
 * Around every tab: the bar at the bottom already keeps clear of the phone's edge, so a page above it does not. `raised`
 * is how far something of the bar stands up over the page, where the page's last button has to stay clear of it. A tab that
 * is not in front stays as it is, so what moves on it by itself is told to rest.
 */
export function AboveDock({
  children,
  raised = 0,
}: Readonly<{ children: ReactNode; raised?: number }>) {
  return (
    <InFrontContext.Provider value={useIsFocused()}>
      <DockContext.Provider value={raised}>{children}</DockContext.Provider>
    </InFrontContext.Provider>
  );
}

/** The room a page leaves at the bottom: for the phone's own edge, or for what stands up from the bar there. */
export function useBottomEdge(): number {
  const { bottom } = useSafeAreaInsets();
  return useContext(DockContext) ?? bottom;
}

export type BodyProps = Readonly<{
  /** The page scrolls as a whole. Leave it out for a page that brings a list or a picture of its own. */
  scroll?: boolean | undefined;
  /** Pull to refresh: what `useRead` or `usePull` gave. It needs `scroll`. */
  pull?: Pull | undefined;
  /** The main action, always in reach: it stands at the bottom, above the keyboard. */
  footer?: ReactNode;
  children?: ReactNode;
}>;

type Frame = Readonly<{
  /** The air at the sides, which the page itself scrolls through. */
  sides: number;
  /** The room for the phone's own edge below. */
  edge: number;
  /** As high as its content, for a sheet; otherwise it fills the page. */
  hugs?: boolean;
  /** Over a picture: without the fine line above the action, which would cut the picture in two. */
  bare?: boolean | undefined;
  /** The line at the top that floats over the page. */
  under?: Floating | undefined;
}>;

type Floating = Readonly<{
  /** How much of the page it covers. */
  height: number;
  /** How far the page goes before anything but its picture passes under the line. */
  from: number;
}>;

/** `top` is for a part to begin with, `whole` for one that belongs to what stands over it: see `scrollTo`. */
type Bring = (part: View | null, how?: "top" | "whole") => void;

const BringContext = createContext<Bring>(() => undefined);

/** Brings a part of the page into view, such as a field that is still empty; `null` goes back to its top. */
export const useBring = (): Bring => useContext(BringContext);

type Places = Readonly<{
  page: RefObject<ScrollView | null>;
  /** Around what scrolls: what can be seen of it. */
  frame: RefObject<View | null>;
  /** At the top of what scrolls: how far a part is from it is how far the page has to go. */
  start: RefObject<View | null>;
}>;

function useScrollTo({ page, frame, start }: Places, covered: number): Bring {
  const animated = useReduceMotion() === false;
  return useCallback(
    (part, how = "top") => {
      const go = (y: number) => page.current?.scrollTo({ y, animated });
      if (part === null) return go(0);
      part.measureInWindow((_x, y, _width, height) =>
        start.current?.measureInWindow((_side, begins) =>
          frame.current?.measureInWindow((_left, edge, _wide, room) => {
            const to = scrollTo({ y, height }, { edge, room, start: begins, covered }, how);
            if (to !== null) go(to);
          }),
        ),
      );
    },
    [page, frame, start, covered, animated],
  );
}

/** Under a line that floats the page fades out into the paper, so no word stands behind a button or the phone's clock. */
function Veil({ height, shown }: Readonly<{ height: number; shown: boolean }>) {
  const { drawn, value } = usePresence(shown, { native: nativeDriver });
  return drawn ? (
    <Animated.View pointerEvents="none" style={[s.veil, { opacity: value }]}>
      <View style={{ height, backgroundColor: c.paper }} />
      <Image
        accessible={false}
        importantForAccessibility="no"
        source={ART["paper-fade"]}
        resizeMode="stretch"
        fadeDuration={0}
        style={s.fade}
      />
    </Animated.View>
  ) : null;
}

/** Where the page passes under the header: a fine line, or a veil where the header floats over it. */
const Edge = ({ under, passed }: Readonly<{ under: Floating | undefined; passed: boolean }>) =>
  under === undefined ? (
    <View pointerEvents="none" style={[s.line, { opacity: passed ? 1 : 0 }]} />
  ) : (
    <Veil height={under.height} shown={passed} />
  );

/** Whether the page has gone further than `from`: it draws again when that changes, and not with every step. */
function usePassed(from: number) {
  const [passed, setPassed] = useState(false);
  const gone = useRef(0);
  useEffect(() => setPassed(gone.current > from), [from]);
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    gone.current = nativeEvent.contentOffset.y;
    setPassed(gone.current > from);
  };
  return { passed, onScroll };
}

/** What scrolls. */
function Scroller({
  pull,
  children,
  sides,
  hugs = false,
  after,
  under,
}: Pick<BodyProps, "pull" | "children"> &
  Pick<Frame, "sides" | "hugs" | "under"> & { after: number }) {
  const page = useRef<ScrollView>(null);
  const frame = useRef<View>(null);
  const start = useRef<View>(null);
  const bring = useScrollTo({ page, frame, start }, under?.height ?? 0);
  const { passed, onScroll } = usePassed(under?.from ?? 4);
  const typing = useFieldInView(bring);
  return (
    <View
      {...typing}
      ref={frame}
      collapsable={false}
      style={[hugs ? s.hugs : s.fill, { marginHorizontal: -sides }]}
    >
      <ScrollView
        ref={page}
        contentContainerStyle={[
          s.page,
          hugs && s.close,
          { paddingHorizontal: sides, paddingBottom: after },
        ]}
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        // Never above 16: Android then drops the last step of a scroll, and the line at the top stays as it was before it.
        scrollEventThrottle={16}
        {...pullControl(pull)}
      >
        <View ref={start} collapsable={false} style={s.start} />
        <BringContext.Provider value={bring}>{children}</BringContext.Provider>
      </ScrollView>
      <Edge under={under} passed={passed} />
    </View>
  );
}

/** The action that stays at the bottom, above the phone's own edge. */
function Foot({ sides, edge, bare, children }: Frame & Readonly<{ children: ReactNode }>) {
  return (
    <View
      style={[
        s.footer,
        { marginHorizontal: -sides, paddingHorizontal: sides, paddingBottom: 14 + edge },
      ]}
    >
      {bare ? null : <View pointerEvents="none" style={s.line} />}
      {children}
    </View>
  );
}

/** Everything under a header: what scrolls, and the action that stays. */
export function PageBody({
  scroll = false,
  pull,
  footer,
  children,
  sides,
  edge,
  hugs = false,
  bare,
  under,
}: BodyProps & Frame) {
  const stays = footer !== undefined && footer !== null;
  return (
    <>
      {scroll ? (
        <Scroller
          pull={pull}
          sides={sides}
          hugs={hugs}
          after={stays ? 20 : 28 + edge}
          under={under}
        >
          {children}
        </Scroller>
      ) : (
        children
      )}
      {stays ? (
        <Foot sides={sides} edge={edge} bare={bare}>
          {footer}
        </Foot>
      ) : null}
    </>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  hugs: { flexShrink: 1 },
  page: { flexGrow: 1, gap: 16, paddingTop: 4 },
  close: { gap: 10 },
  start: { position: "absolute", top: 0 },
  line: { position: "absolute", top: 0, start: 0, end: 0, height: 1, backgroundColor: c.rule },
  veil: { position: "absolute", top: 0, start: 0, end: 0 },
  fade: { width: "100%", height: 22, transform: [{ scaleY: -1 }] },
  footer: { gap: 10, paddingTop: 12 },
});
