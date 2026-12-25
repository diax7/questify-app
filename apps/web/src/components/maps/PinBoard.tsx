"use client";

import type { Language, TeamMap } from "@questify/shared";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { MapSheet, standsAt } from "#src/components/maps/MapSheet.tsx";
import styles from "#src/components/maps/maps.module.css";
import { PinSign } from "#src/components/maps/PinSign.tsx";
import { useGrip } from "#src/components/maps/use-grip.ts";
import type { PinHand } from "#src/components/maps/use-pin-hand.ts";
import { roomForNames, type NameSide, type Reach, type Spot } from "#src/lib/map-board.ts";
import { drawnPin, type DrawnPin, type Signing } from "#src/lib/map-pins.ts";
import type { Unplaced } from "#src/lib/map-unplaced.ts";
import { mapName } from "#src/lib/maps.ts";
import type { Naming } from "#src/lib/pin-form.ts";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";

/** What a sign takes up around its place, in pixels: the pin of a quest stands on it, a round plate lies over it. */
const REACH: Readonly<Record<"quest" | "plate", Reach>> = {
  quest: { side: 20, above: 44, below: 2 },
  plate: { side: 20, above: 20, below: 20 },
};
/** The sign of the chosen pin is lifted, and larger. */
const LIFTED: typeof REACH = {
  quest: { side: 24, above: 52, below: 2 },
  plate: { side: 24, above: 24, below: 24 },
};

/** Whose name is written first where there is little room: a service says by its sign what it is. */
const NAMED = ["section", "booth", "quest", "amenity"] as const;

const NOWHERE: ReadonlyMap<string, NameSide> = new Map();

/** Which names have room on the map as it is drawn now, and on which side of their pin; the chosen pin's comes first. */
function useNames(
  sheet: RefObject<HTMLElement | null>,
  pins: readonly DrawnPin[],
  chosen: string | null,
): ReadonlyMap<string, NameSide> {
  const [sides, setSides] = useState(NOWHERE);
  useEffect(() => {
    const map = sheet.current;
    if (map === null) {
      return undefined;
    }
    const measured = ({ id, pin, sign }: DrawnPin) => {
      // What waits for its place has no id yet: its key holds its name, which may have quotes in it.
      const name = map.querySelector<HTMLElement>(`[data-name="${CSS.escape(id)}"]`);
      const always = id === chosen;
      return name === null
        ? []
        : [
            {
              id,
              at: { x: pin.x, y: pin.y },
              reach: (always ? LIFTED : REACH)[sign.kind === "quest" ? "quest" : "plate"],
              width: name.offsetWidth,
              height: name.offsetHeight,
              always,
            },
          ];
    };
    const lay = () => {
      const named = [
        ...pins.filter(({ id }) => id === chosen),
        ...NAMED.flatMap((kind) =>
          pins.filter(({ id, pin }) => pin.kind === kind && id !== chosen),
        ),
      ].flatMap(measured);
      setSides(roomForNames(named, { width: map.clientWidth, height: map.clientHeight }));
    };
    const watch = new ResizeObserver(lay);
    watch.observe(map);
    return () => watch.disconnect();
  }, [sheet, pins, chosen]);
  return sides;
}

/** What can be done with a pin; an event that is only read has none of it. */
type Held = Readonly<{ grip: object; held: boolean; leave: (() => void) | undefined }>;

/** One pin at its place: its sign, and its name where that has room or as long as somebody points at it. */
function Pin({
  language,
  drawn: { id, pin, sign, name },
  at,
  said,
  side,
  current,
  hand,
}: Readonly<{
  language: Language;
  drawn: DrawnPin;
  at: Spot;
  /** What a press on it does, or what it is. */
  said: string;
  side: NameSide | undefined;
  /** Somebody has chosen it. */
  current: boolean;
  hand: Held | undefined;
}>) {
  const looks = {
    className: styles.pin,
    "data-pin": id,
    "data-quest": sign.kind === "quest" ? "" : undefined,
  };
  return (
    <li
      className={styles.place}
      style={standsAt(at)}
      data-kind={pin.kind}
      data-held={hand?.held === true ? "" : undefined}
      data-current={current ? "" : undefined}
    >
      {hand === undefined ? (
        <span {...looks} role="img" aria-label={said}>
          <PinSign language={language} sign={sign} />
        </span>
      ) : (
        <button
          {...looks}
          type="button"
          aria-label={said}
          aria-current={current ? "true" : undefined}
          aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
          onBlur={hand.leave}
          {...hand.grip}
        >
          <PinSign language={language} sign={sign} />
        </button>
      )}
      <span className={styles.name} data-name={id} data-side={side} aria-hidden="true">
        <bdi>{name}</bdi>
      </span>
    </li>
  );
}

/** Every pin of the map, and last what waits for its place. */
const useWithTaken = (
  pins: readonly DrawnPin[],
  taken: Unplaced | null,
  { naming, sponsors }: Signing,
): readonly DrawnPin[] =>
  useMemo(
    () => (taken === null ? pins : [...pins, drawnPin(taken.key, taken.pin, { naming, sponsors })]),
    [pins, taken, naming, sponsors],
  );

const hundredth = (part: number): number => Math.round(part / 10);

/** Somebody who cannot see the map hears where the pin in the hand is now. */
function Told({
  naming: { t },
  drawn,
  held,
}: Readonly<{ naming: Naming; drawn: readonly DrawnPin[]; held: PinHand["held"] }>) {
  const inHand = drawn.find(({ id }) => id === held?.key);
  return (
    <ScreenReaderOnly>
      <span role="status">
        {held === null || inHand === undefined
          ? null
          : t("program.map.at", {
              name: inHand.name,
              x: hundredth(held.at.x),
              y: hundredth(held.at.y),
            })}
      </span>
    </ScreenReaderOnly>
  );
}

type Ways = Readonly<{
  /** Chooses a pin, and opens the one that is chosen. Nothing for an event that is only read, and so is the other. */
  press: ((id: string) => void) | undefined;
  /** Starts a new pin at a place. */
  start: ((at: Spot) => void) | undefined;
}>;

/** The pins, each at its place. */
function Pins({
  naming: { language, t },
  drawn,
  sheet,
  hand: { held, taken, at, hold, drop, back },
  chosen,
  press,
}: Readonly<{
  naming: Naming;
  drawn: readonly DrawnPin[];
  sheet: RefObject<HTMLDivElement | null>;
  hand: PinHand;
  chosen: string | null;
  press: Ways["press"];
}>) {
  const sides = useNames(sheet, drawn, chosen);
  const inHand = held === null ? undefined : held.key;
  const waiting = taken === null ? undefined : taken.key;
  const grip = useGrip(sheet, {
    move: (key, to, by) => hold({ key, at: to, by }),
    drop,
    back,
    // What is in the hand is put down by a press.
    press: (key) => (inHand === key ? drop() : press?.(key)),
  });
  // A pin that is moved by the arrow keys is put down when somebody goes on to something else: once they are there, so
  // that a question it brings gives the keyboard back to that.
  const leave = held?.by === "keys" && inHand !== waiting ? () => void setTimeout(drop) : undefined;
  const saidOf = ({ id, pin, name }: DrawnPin) =>
    id === waiting
      ? t("program.map.put", { name })
      : t("program.map.pin", { name, kind: t(`maps.pin.kind.${pin.kind}`) });
  return (
    <ul className={styles.pins} data-free={waiting === undefined ? undefined : ""}>
      {drawn.map((one) => {
        const { id, pin } = one;
        const spot = at(id, pin);
        const mine = inHand === id;
        return (
          <Pin
            key={id}
            language={language}
            drawn={one}
            at={spot}
            said={saidOf(one)}
            side={sides.get(id)}
            current={id === chosen}
            hand={press && { grip: grip(id, spot), held: mine, leave: mine ? leave : undefined }}
          />
        );
      })}
    </ul>
  );
}

/**
 * The map with everything that stands on it (OD-36). A pin is carried to its place by the mouse or a finger, or moved by
 * the arrow keys. A press chooses one: it is lifted and says its whole name. A press on an empty place starts a new pin
 * there, or puts down what somebody took from the list.
 */
export function PinBoard({
  map,
  pins,
  naming,
  sponsors,
  hand,
  chosen,
  press,
  start,
}: Ways &
  Signing &
  Readonly<{
    map: TeamMap;
    /** Those of this map. */
    pins: readonly DrawnPin[];
    hand: PinHand;
    chosen: string | null;
  }>) {
  const sheet = useRef<HTMLDivElement>(null);
  const { held, taken, hold, drop } = hand;
  const drawn = useWithTaken(pins, taken, { naming, sponsors });
  /** What was taken from the list, while it follows the mouse. */
  const waiting = held !== null && held.key === taken?.key ? held : null;
  const over = waiting === null ? undefined : (at: Spot) => hold({ ...waiting, at });
  const put = (at: Spot) => {
    over?.(at);
    drop();
  };
  return (
    <>
      <MapSheet
        map={map}
        label={naming.t("maps.page.board", { name: mapName(map, naming.language) })}
        sheet={sheet}
        over={over}
        press={over === undefined ? start : put}
      >
        <Pins
          naming={naming}
          drawn={drawn}
          sheet={sheet}
          hand={hand}
          chosen={chosen}
          press={press}
        />
      </MapSheet>
      <Told naming={naming} drawn={drawn} held={held} />
    </>
  );
}
