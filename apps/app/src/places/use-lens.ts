import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  Animated,
  PanResponder,
  type GestureResponderEvent,
  type GestureResponderHandlers,
  type PanResponderGestureState,
  type View,
} from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import {
  CLOSEST,
  STEP,
  WHOLE,
  centred,
  held,
  pinch,
  sees,
  zoomed,
  type Lens,
  type Point,
  type Size,
} from "#src/places/lens.ts";

/** What moves the paper: three values that every pin and the picture share. */
export type Moving = Readonly<{ zoom: Animated.Value; x: Animated.Value; y: Animated.Value }>;

export type Looking = Readonly<{
  /** Where the paper comes to rest: what is drawn for it, such as which pins stand together. */
  lens: Lens;
  moving: Moving;
  /** What keeps pins and names in their size while the paper grows. */
  upright: Animated.AnimatedInterpolation<number>;
  hands: GestureResponderHandlers;
  closer: () => void;
  wider: () => void;
  /** Brings a point of the paper into the middle, this close. */
  bring: (point: Point, zoom: number) => void;
  /** The same, only when the point cannot be seen. */
  reveal: (point: Point) => void;
}>;

/** How far a finger may slip and still have tapped. */
const SLIP = 7;
/** Two taps within this time are one. */
const TWICE_MS = 320;

const fingers = ({ nativeEvent }: GestureResponderEvent): number =>
  nativeEvent.touches?.length ?? 1;

type Began = Readonly<{ lens: Lens; dx: number; dy: number }>;
type Pinched = Readonly<{ lens: Lens; apart: number; middle: Point }>;

/** What the fingers do, told to `look`: where the paper goes under them, and where it stays. */
function handsOn(
  frame: RefObject<View | null>,
  look: Readonly<{
    now: () => Lens;
    size: () => Size;
    /** Follows the fingers. */
    follow: (lens: Lens) => void;
    /** They are gone. */
    rest: () => void;
    glide: (lens: Lens) => void;
  }>,
) {
  let began: Began | null = null;
  let two: Pinched | null = null;
  let moved = false;
  let tapped: Readonly<{ at: number; point: Point }> | null = null;
  const inFrame = ({ pageX, pageY }: Readonly<{ pageX: number; pageY: number }>): Point => {
    const box = frame.current?.getBoundingClientRect();
    return { x: pageX - (box?.x ?? 0), y: pageY - (box?.y ?? 0) };
  };
  const close = () => look.now().zoom > 1;
  const takes = (event: GestureResponderEvent, { dx, dy }: PanResponderGestureState) =>
    fingers(event) > 1 || (close() && Math.hypot(dx, dy) > SLIP);

  /** Two fingers: closer or wider, and along with them. */
  const spread = (event: GestureResponderEvent): void => {
    const [one, other] = event.nativeEvent.touches;
    if (one === undefined || other === undefined) return;
    const { apart, middle } = pinch(inFrame(one), inFrame(other));
    moved = true;
    began = null;
    two ??= { lens: look.now(), apart, middle };
    const near = zoomed(two.lens, (two.lens.zoom * apart) / two.apart, two.middle, look.size());
    look.follow(
      held(
        { ...near, x: near.x + middle.x - two.middle.x, y: near.y + middle.y - two.middle.y },
        look.size(),
      ),
    );
  };

  /** One finger moves a map that is closer than its window. A whole one lets the page move instead. */
  const drag = ({ dx, dy }: PanResponderGestureState): void => {
    if (two !== null || began === null) {
      two = null;
      began = { lens: look.now(), dx, dy };
    }
    if (Math.hypot(dx, dy) > SLIP) moved = true;
    if (!close()) return;
    const { lens } = began;
    look.follow(
      held({ ...lens, x: lens.x + dx - began.dx, y: lens.y + dy - began.dy }, look.size()),
    );
  };

  /** Two quick taps on the paper bring it closer there, and from the closest back to the whole map. */
  const tap = (event: GestureResponderEvent): void => {
    const point = inFrame(event.nativeEvent);
    const at = Date.now();
    const twice =
      tapped !== null &&
      at - tapped.at < TWICE_MS &&
      Math.hypot(tapped.point.x - point.x, tapped.point.y - point.y) < SLIP * 5;
    tapped = twice ? null : { at, point };
    if (!twice) return;
    const lens = look.now();
    const back = lens.zoom > CLOSEST * 0.9;
    look.glide(back ? WHOLE : zoomed(lens, lens.zoom * STEP * 1.2, point, look.size()));
  };

  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: (event) => fingers(event) > 1,
    onMoveShouldSetPanResponderCapture: takes,
    onPanResponderGrant: () => {
      began = { lens: look.now(), dx: 0, dy: 0 };
      two = null;
      moved = false;
    },
    onPanResponderMove: (event, gesture) => (fingers(event) > 1 ? spread(event) : drag(gesture)),
    onPanResponderRelease: (event) => {
      if (moved) look.rest();
      else tap(event);
    },
    onPanResponderTerminate: () => look.rest(),
    // A page that wants to scroll may have the finger as long as the whole map is seen.
    onPanResponderTerminationRequest: () => !close() && two === null,
    onShouldBlockNativeResponder: (event) => close() || fingers(event) > 1,
  }).panHandlers;
}

/** The paper under the fingers and the buttons. `size` is its window; a new one shows the whole map again. */
export function useLens(size: Size, frame: RefObject<View | null>): Looking {
  const animates = useReduceMotion() === false;
  const [lens, setLens] = useState(WHOLE);
  const [moving] = useState<Moving>(() => ({
    zoom: new Animated.Value(1),
    x: new Animated.Value(0),
    y: new Animated.Value(0),
  }));
  const [upright] = useState(() => Animated.divide(1, moving.zoom));
  const now = useRef<Lens>(WHOLE);
  const latest = useRef({ size, animates });
  latest.current = { size, animates };

  const follow = useCallback(
    (to: Lens) => {
      now.current = to;
      moving.zoom.setValue(to.zoom);
      moving.x.setValue(to.x);
      moving.y.setValue(to.y);
    },
    [moving],
  );
  const glide = useCallback(
    (to: Lens) => {
      setLens(to);
      if (!latest.current.animates) return follow(to);
      now.current = to;
      const go = (value: Animated.Value, toValue: number) =>
        Animated.timing(value, {
          toValue,
          duration: beat.arrive,
          easing: ease.out,
          useNativeDriver: nativeDriver,
          isInteraction: false,
        });
      Animated.parallel([go(moving.zoom, to.zoom), go(moving.x, to.x), go(moving.y, to.y)]).start();
    },
    [follow, moving],
  );
  const { width, height } = size;
  useEffect(() => {
    follow(WHOLE);
    setLens(WHOLE);
  }, [width, height, follow]);

  const [hands] = useState(() =>
    handsOn(frame, {
      now: () => now.current,
      size: () => latest.current.size,
      follow,
      rest: () => setLens(now.current),
      glide,
    }),
  );
  const ways = useMemo(() => {
    const step = (by: number) => {
      const { size: room } = latest.current;
      const middle = { x: room.width / 2, y: room.height / 2 };
      glide(zoomed(now.current, now.current.zoom * by, middle, room));
    };
    const bring = (point: Point, zoom: number) => glide(centred(point, zoom, latest.current.size));
    return {
      closer: () => step(STEP),
      wider: () => step(1 / STEP),
      bring,
      reveal: (point: Point) => {
        if (!sees(now.current, point, latest.current.size)) bring(point, now.current.zoom);
      },
    };
  }, [glide]);
  return { lens, moving, upright, hands, ...ways };
}
