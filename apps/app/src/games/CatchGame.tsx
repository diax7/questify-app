import {
  EXPEDITION as c,
  catchV1,
  formatNumber,
  tickStartMs,
  type CatchParams,
  type CatchState,
} from "@questify/shared";
import * as Haptics from "#src/platform/haptics.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { CURRENCY_ART } from "#src/art/meaning.ts";
import { GameStatus } from "#src/games/GameStatus.tsx";
import { PauseCover, usePausableRound } from "#src/games/RealtimeRound.tsx";
import { InRoom, type Room } from "#src/games/room.tsx";
import {
  fallingItems,
  frame,
  gameTime,
  startCatch,
  toBoardUnits,
  type CatchLoop,
} from "#src/games/realtime.ts";
import { GamePicture, useGameArt } from "#src/games/art.tsx";
import { monotonicNow, secondsLeftOf, type Finished } from "#src/games/round.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** The falling items' faces (ADR-218), the five coins of the game; the seed picks one per item. */
const FACES = [
  CURRENCY_ART.coin,
  CURRENCY_ART.crownCoin,
  CURRENCY_ART.gem,
  CURRENCY_ART.leaf,
  CURRENCY_ART.star,
] as const;

/** At most this many items fall at once at any level: the views are a fixed pool, moved every frame. */
const POOL = 4;

const haptic = (run: () => Promise<void>) => void run().catch(() => undefined);

/** Where the world stands between tick k and k + 1, for drawing only (never fed back): 0 to 1. */
function between(t: number, tick: number): number {
  const start = tickStartMs(tick);
  return Math.min(1, Math.max(0, (t - start) / (tickStartMs(tick + 1) - start)));
}

/** The basket's x drawn this frame: part way to where the next tick puts it. */
function drawnBasket(state: CatchState, part: number): number {
  const speed = state.params.basketSpeed;
  return state.basket + Math.max(-speed, Math.min(speed, state.target - state.basket)) * part;
}

type Field = Readonly<{
  width: number;
  height: number;
  item: number;
  basket: number;
  basketHeight: number;
}>;

/** How much higher than wide the field is. */
const TALL = 1.25;
const WIDEST = 520;

const fieldOf = (width: number, params: CatchParams): Field => ({
  width,
  height: Math.round(width * TALL),
  item: Math.round(width * 0.1),
  basket: (params.basketHalf * 2 * width) / 1000,
  basketHeight: Math.round(width * 0.07),
});

/** What a frame shows beyond the moving views: the falling set, the catches and the seconds left. */
type Shown = Readonly<{ falling: readonly number[]; caught: number; left: number }>;

/** Draws a frame: the basket and the falling items move without a render; the counters render when they change. */
function useCatchDraw(params: CatchParams, field: Field) {
  const caughtSeen = useRef(0);
  const [shown, setShown] = useState<Shown>({
    falling: [],
    caught: 0,
    left: params.timeLimitSeconds,
  });
  const basketX = useRef(new Animated.Value((field.width - field.basket) / 2)).current;
  const pool = useRef(Array.from({ length: POOL }, () => new Animated.ValueXY())).current;
  const draw = useMemo(
    () => (state: CatchState, at: number) => {
      const part = between(at, state.tick);
      basketX.setValue((drawnBasket(state, part) * field.width) / 1000 - field.basket / 2);
      const falling = fallingItems(state).slice(0, POOL);
      falling.forEach((index, slot) => {
        const item = state.items[index];
        const fallen =
          item === undefined ? 0 : Math.min(1, (state.tick + part - item.spawn) / params.fallTicks);
        pool[slot]?.setValue({
          x: ((item?.x ?? 0) * field.width) / 1000 - field.item / 2,
          y: fallen * (field.height - field.basketHeight - field.item),
        });
      });
      const left = secondsLeftOf(params.timeLimitSeconds, at);
      if (state.caught > caughtSeen.current) {
        caughtSeen.current = state.caught;
        haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
      }
      setShown((before) => {
        const same =
          before.falling.join() === falling.join() &&
          before.caught === state.caught &&
          before.left === left;
        return same ? before : { falling, caught: state.caught, left };
      });
    },
    [basketX, pool, field, params],
  );
  return { draw, shown, basketX, pool };
}

/** The finger on the field in board units, newest first; the frame loop takes it and clears it. */
function useFinger(fieldWidth: number) {
  const finger = useRef<number | null>(null);
  const fieldX = useRef(0);
  const responder = useMemo(() => {
    const follow = (pageX: number) => {
      finger.current = toBoardUnits(pageX - fieldX.current, fieldWidth);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // The finger keeps the basket to its end, whatever else on the screen would like to have it.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => follow(event.nativeEvent.pageX),
      onPanResponderMove: (event) => follow(event.nativeEvent.pageX),
    });
  }, [fieldWidth]);
  return { finger, responder, fieldX };
}

/**
 * The frame loop (ADR-216): each frame reads the clock once, records the finger through the replay's gate, advances
 * the world, then moves the views; React renders only when what is shown changes.
 */
function useCatchFrames(
  loop: { current: CatchLoop },
  finger: { current: number | null },
  read: ReturnType<typeof usePausableRound>["read"],
  draw: (state: CatchState, at: number) => void,
  end: () => void,
) {
  useEffect(() => {
    let request = 0;
    let running = true;
    const step = () => {
      const now = monotonicNow();
      const pause = read(now);
      if (pause.cover === "none" && !pause.ended) {
        const at = gameTime(pause.clock, now);
        const seen = finger.current;
        finger.current = null;
        loop.current = frame(loop.current, at, seen);
        draw(loop.current.state, at);
        if (loop.current.ended) {
          end();
          running = false;
        }
      }
      if (running) {
        request = requestAnimationFrame(step);
      }
    };
    request = requestAnimationFrame(step);
    return () => {
      running = false;
      cancelAnimationFrame(request);
    };
  }, [loop, finger, read, draw, end]);
}

/** A falling item's face: the organizer's item for it (T-305b), else the currency art. */
function ItemFace({ face, size }: Readonly<{ face: number; size: number }>) {
  const { t } = useI18n();
  const items = useGameArt().images.items;
  const box = { width: size, height: size };
  return (
    <GamePicture
      imageId={items?.[face]}
      label={t("image.item", { n: face + 1 })}
      size="small"
      style={box}
      fallback={<Art name={FACES[face] ?? FACES[0]} size={size} />}
    />
  );
}

/**
 * Catch on its server-issued round (T-305c, ADR-216): items fall from the seed on the fixed tick and the player drags
 * the basket. A fixed pool of views moves every frame. The field never mirrors. Ends on the last tick, or at once
 * when the app comes back with too little of the result window left.
 *
 * Reduce Motion (T-808): not read here. The falling items are the game, not decoration (WCAG 2.2.2 and 2.3.3 exempt
 * motion that is essential to the function), and their speed is the server's `fallTicks` in the signed round, which the
 * server replays to check the result: slowing or stilling them on the phone would fail that replay and break the
 * game.
 */
export function CatchGame({
  seed,
  params,
  room,
  deadlineAt,
  offsetMs,
  onFinish,
}: Readonly<{
  seed: number;
  params: CatchParams;
  room: Room;
  deadlineAt: string;
  offsetMs: number;
  onFinish: (finished: Finished) => void;
}>) {
  const { t, language } = useI18n();
  const loop = useRef(startCatch(seed, params));
  const finished = useRef(false);
  const [end] = useState(() => () => {
    if (!finished.current) {
      finished.current = true;
      onFinish({ inputs: [...loop.current.inputs], claimed: catchV1.resultOf(loop.current.state) });
    }
  });
  const round = usePausableRound(
    { limitSeconds: params.timeLimitSeconds, deadlineAt, offsetMs },
    end,
  );
  const fieldWidth = Math.floor(Math.min(room.width, room.height / TALL, WIDEST));
  const field = useMemo(() => fieldOf(fieldWidth, params), [fieldWidth, params]);
  const { draw, shown, basketX, pool } = useCatchDraw(params, field);
  const { finger, responder, fieldX } = useFinger(field.width);
  const fieldView = useRef<View>(null);
  useCatchFrames(loop, finger, round.read, draw, end);
  const nudge = (by: number) => {
    finger.current = Math.max(0, Math.min(1000, loop.current.state.target + by));
  };

  return (
    <>
      <GameStatus
        secondsLeft={shown.left}
        reached={t("play.game.caught", { caught: formatNumber(shown.caught, language) })}
      />
      <InRoom>
        <Directed
          direction="ltr"
          ref={fieldView}
          onLayout={() => fieldView.current?.measureInWindow((x) => void (fieldX.current = x))}
          style={[s.field, { width: field.width, height: field.height }]}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t("play.game.basket")}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(event) =>
            nudge(event.nativeEvent.actionName === "increment" ? 100 : -100)
          }
          {...responder.panHandlers}
        >
          {pool.map((position, slot) => {
            const index = shown.falling[slot];
            const face = index === undefined ? undefined : loop.current.state.items[index]?.face;
            return face === undefined ? null : (
              <Animated.View
                key={slot}
                pointerEvents="none"
                style={[s.item, { transform: position.getTranslateTransform() }]}
              >
                <ItemFace face={face} size={field.item} />
              </Animated.View>
            );
          })}
          <Animated.View
            pointerEvents="none"
            style={[
              s.basket,
              {
                width: field.basket,
                height: field.basketHeight,
                transform: [{ translateX: basketX }],
              },
            ]}
          >
            <View style={s.rim} />
          </Animated.View>
          <PauseCover cover={round.cover} />
        </Directed>
      </InRoom>
    </>
  );
}

const s = StyleSheet.create({
  field: {
    alignSelf: "center",
    overflow: "hidden",
    borderWidth: 2,
    borderColor: c.gold,
    borderRadius: 18,
    backgroundColor: c.ivory,
    boxShadow: "0 8px 20px #6B451424",
  },
  item: { position: "absolute", top: 0, left: 0 },
  // A palm basket with its rim on top.
  basket: {
    position: "absolute",
    bottom: 0,
    left: 0,
    backgroundColor: "#A8702F",
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    boxShadow: "inset 0 -5px 8px #6B451480",
  },
  rim: {
    height: 6,
    marginHorizontal: -3,
    borderRadius: 3,
    backgroundColor: c.gold,
    boxShadow: "0 1px 2px #5A3A1566",
  },
});
