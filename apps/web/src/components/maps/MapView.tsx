"use client";

import type { TeamMap } from "@questify/shared";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { flushSync } from "react-dom";
import { AddPin } from "#src/components/maps/AddPin.tsx";
import { MapBand } from "#src/components/maps/MapBand.tsx";
import { ratioOf } from "#src/components/maps/MapSheet.tsx";
import styles from "#src/components/maps/maps.module.css";
import { PinBoard } from "#src/components/maps/PinBoard.tsx";
import { PinList } from "#src/components/maps/PinList.tsx";
import { UnplacedList } from "#src/components/maps/Unplaced.tsx";
import type { EventMaps } from "#src/components/maps/use-event-maps.ts";
import type { MapActions } from "#src/components/maps/use-map-actions.tsx";
import type { OpenMap } from "#src/components/maps/use-open-map.ts";
import { usePinHand } from "#src/components/maps/use-pin-hand.ts";
import { freeSpot } from "#src/lib/map-board.ts";
import { drawnPins } from "#src/lib/map-pins.ts";
import type { Unplaced } from "#src/lib/map-unplaced.ts";

/** A pin on the map, or the row something is taken `from`, by its key. */
type Target = Readonly<{ on: "pin" | "from"; key: string }>;

const isAt = (part: HTMLElement | undefined): boolean =>
  part !== undefined && document.activeElement === part;

function focusOn(root: HTMLElement, { on, key }: Target): void {
  const all = [...root.querySelectorAll<HTMLElement>(`[data-${on}]`)];
  const there = all.find(({ dataset }) => dataset[on] === key);
  there?.focus();
  if (!isAt(there)) {
    root.querySelector<HTMLElement>("[data-add]")?.focus();
  }
}

/** Puts the keyboard on a pin or on a row of the list, once it is drawn; on the way to one more pin where neither is. */
function useFocusOn(root: RefObject<HTMLElement | null>): (target: Target) => void {
  const [wanted, setWanted] = useState<Target | null>(null);
  useEffect(() => {
    if (wanted !== null && root.current !== null) {
      focusOn(root.current, wanted);
      setWanted(null);
    }
  }, [root, wanted]);
  return setWanted;
}

/** Puts into the hand what a link from another page brought along, as soon as it is known. */
function useBrought(
  { booth, boothTaken }: OpenMap,
  things: readonly Unplaced[],
  hold: (thing: Unplaced) => void,
): void {
  const thing = booth === null ? undefined : things.find(({ sponsorId }) => sponsorId === booth);
  useEffect(() => {
    if (thing !== undefined) {
      hold(thing);
      boothTaken();
    }
    // What holds it is a new function on every drawing; only the thing itself starts this.
  }, [thing]);
}

const still = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Makes room for the names beside the map: where they stand under it, on a narrow page, the map goes up. */
function showNames(map: HTMLElement, names: HTMLElement, byKeys: boolean): void {
  const under = names.offsetTop > map.offsetTop;
  if (under) {
    map.scrollIntoView({ block: "start", behavior: still() ? "auto" : "smooth" });
  }
  // On a phone the keyboard of a search field would cover the list.
  if (byKeys || !under) {
    names.querySelector<HTMLElement>("input, li button")?.focus({ preventScroll: true });
  }
}

/** Opens and closes the list of the pins, with the focus where somebody goes on. */
function useListing(
  { listed, list, unlist }: OpenMap["chosen"],
  view: RefObject<HTMLElement | null>,
) {
  const close = () => {
    flushSync(unlist);
    view.current?.querySelector<HTMLElement>("[data-count]")?.focus();
  };
  const open = (byKeys: boolean) => {
    flushSync(list);
    const [map, names] = view.current?.children ?? [];
    if (map instanceof HTMLElement && names instanceof HTMLElement) {
      showNames(map, names, byKeys);
    }
  };
  return {
    listed,
    close,
    list: (opens: boolean, byKeys: boolean) => (opens ? open(byKeys) : close()),
  };
}

type Shown = Readonly<{ here: EventMaps; map: TeamMap; ways: OpenMap }>;

/** The pins of this map as they are drawn, and the hand that moves them and puts new ones. */
function useMapPins({ here, map, ways }: Shown, view: RefObject<HTMLElement | null>) {
  const { api, naming, sponsors, unplaced, refresh } = here;
  const { chosen } = ways;
  const focus = useFocusOn(view);
  const pins = useMemo(
    () => drawnPins(map.pins, { naming, sponsors }),
    [map.pins, naming, sponsors],
  );
  const saves = { language: naming.language, api, map, refresh };
  const hand = usePinHand(saves, (pin, from) => {
    // Somebody may look at another map by now.
    if (pin !== undefined && view.current !== null) {
      chosen.lift(pin);
    }
    focus(pin === undefined ? { on: "from", key: from } : { on: "pin", key: pin });
  });
  const hold = (thing: Unplaced) => {
    hand.take(thing, freeSpot(map.pins));
    focus({ on: "pin", key: thing.key });
  };
  useBrought(ways, unplaced, hold);
  return { pins, hand, hold };
}

/** Beside the map: the names of its pins while that list is open, else what has no pin yet. */
function Beside({
  here: { naming, sponsors, unplaced, changes },
  ways: { chosen, openPin },
  pins,
  hand,
  hold,
  close,
}: Shown & ReturnType<typeof useMapPins> & Readonly<{ close: () => void }>) {
  if (chosen.listed && pins.length > 0) {
    return (
      <PinList
        naming={naming}
        pins={pins}
        chosen={chosen.id}
        choose={chosen.choose}
        edit={changes ? openPin : undefined}
        close={close}
      />
    );
  }
  return changes ? (
    <UnplacedList
      naming={naming}
      sponsors={sponsors}
      things={unplaced}
      taken={hand.taken?.key}
      // Another press on what is in the hand lays it back.
      take={(thing) => (hand.taken?.key === thing.key ? hand.back() : hold(thing))}
    />
  ) : null;
}

/** One map: its pins on it, over it their number and what can be done with it, and a list beside it. */
export function MapView({
  here,
  map,
  ways,
  actions: { menuOf, picture },
}: Shown & Readonly<{ actions: MapActions }>) {
  const { maps, naming, sponsors, unplaced, changes } = here;
  const { chosen, startPin, openPin } = ways;
  const view = useRef<HTMLDivElement>(null);
  const shown = { here, map, ways };
  const parts = useMapPins(shown, view);
  const listing = useListing(chosen, view);
  const press = (id: string) => (id === chosen.id ? openPin(id) : chosen.choose(id));
  return (
    <div ref={view} className={styles.view} style={{ "--ratio": ratioOf(map) } as CSSProperties}>
      <div className={styles.table}>
        <MapBand
          language={naming.language}
          map={map}
          named={maps.length > 1}
          pins={listing}
          menuOf={menuOf}
          change={changes ? (image) => picture(map, image) : undefined}
        >
          {changes ? (
            <AddPin
              naming={naming}
              sponsors={sponsors}
              things={unplaced}
              take={parts.hold}
              start={() => startPin(freeSpot(map.pins))}
            />
          ) : null}
        </MapBand>
        <PinBoard
          map={map}
          naming={naming}
          sponsors={sponsors}
          pins={parts.pins}
          hand={parts.hand}
          chosen={chosen.id}
          press={changes ? press : undefined}
          start={changes ? startPin : undefined}
        />
      </div>
      <Beside {...shown} {...parts} close={listing.close} />
      {parts.hand.dialog}
    </div>
  );
}
