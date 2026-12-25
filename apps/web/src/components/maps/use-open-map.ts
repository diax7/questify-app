"use client";

import type { TeamMap, TeamMapPin } from "@questify/shared";
import { useEffect, useMemo, useState } from "react";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { useChosenPin } from "#src/components/maps/use-chosen-pin.ts";
import type { EventMaps } from "#src/components/maps/use-event-maps.ts";
import { freeSpot, onMap, type Spot } from "#src/lib/map-board.ts";
import { useAddress, useOpening } from "#src/ui/address.tsx";

/** What the page can have open: a map's own form (`edit`, `new`), or a pin's (`pin`, and `at` for where a new one goes). */
const OVER = ["edit", "new", "pin", "at"] as const;
/** All of it, the map that is shown, and the pin that is chosen on it. */
const WHOLE = [...OVER, "map", "on"] as const;

const isOver = (name: string): name is (typeof OVER)[number] =>
  (OVER as readonly string[]).includes(name);

const NEW = "new";

/** What stands over the maps; null for something new. */
export type Open =
  | Readonly<{ kind: "map"; map: TeamMap | null }>
  | Readonly<{ kind: "pin"; map: TeamMap; pin: TeamMapPin | null; at: Spot }>;

type Pinned = Readonly<{ id: string; map: TeamMap; pin: TeamMapPin }>;

const NO_MAPS: readonly TeamMap[] = [];

/** A place as the address writes it, `420-310`. */
const written = ({ x, y }: Spot): string => `${x}-${y}`;

/** Where a new pin goes: the place in the address, else one where nothing stands yet. */
function placeIn(at: string | null, { pins }: TeamMap): Spot {
  const [, x, y] = /^(\d{1,4})-(\d{1,4})$/.exec(at ?? "") ?? [];
  return x === undefined || y === undefined
    ? freeSpot(pins)
    : onMap({ x: Number(x), y: Number(y) });
}

type Read = (name: (typeof WHOLE)[number]) => string | null;

/** What the address asks for; null for what is not there. */
function openOf(
  read: Read,
  {
    edited,
    pinned,
    shown,
  }: Readonly<{
    edited: TeamMap | null;
    pinned: Pinned | null;
    shown: TeamMap | null;
  }>,
): Open | null {
  if (read("new") !== null) {
    return { kind: "map", map: null };
  }
  if (edited !== null) {
    return { kind: "map", map: edited };
  }
  if (pinned !== null) {
    return { kind: "pin", map: pinned.map, pin: pinned.pin, at: pinned.pin };
  }
  return read("pin") === NEW && shown !== null
    ? { kind: "pin", map: shown, pin: null, at: placeIn(read("at"), shown) }
    : null;
}

/** The map something is open of or chosen on, else the one in the address. */
const wantedOf = (read: Read, edited: TeamMap | null, chosen: TeamMap | undefined): string | null =>
  edited?.id ?? chosen?.id ?? read("map");

/** The map that is looked at: the wanted one, the one that was shown before, or the first. */
function useShown(maps: readonly TeamMap[], wanted: string | null): TeamMap | null {
  const [last, setLast] = useState<string | null>(null);
  const map = maps.find(({ id }) => id === (wanted ?? last)) ?? maps[0] ?? null;
  const id = map === null ? null : map.id;
  useEffect(() => setLast(id), [id]);
  return map;
}

/** The address of the maps: which one is shown and what is open over it. Nothing opens over an archived event. */
export function useOpenMap({ needs, maps, changes }: EventMaps) {
  const over = useOpening(OVER);
  const whole = useAddress(WHOLE);
  const handed = useAddress(["booth"]);
  const read: Read = (name) => (isOver(name) ? over.read(name) : whole.read(name));
  const there = changes ? maps : NO_MAPS;
  const pins = useMemo<readonly Pinned[]>(
    () => there.flatMap((map) => map.pins.map((pin) => ({ id: pin.id, map, pin }))),
    [there],
  );
  const edited = useOpened(there, read("edit"));
  const pinned = useOpened(pins, read("pin"));
  const chosen = useChosenPin(maps, pinned && pinned.id);
  const shown = useShown(maps, wantedOf(read, edited, chosen.map));
  const open = changes ? openOf(read, { edited, pinned, shown }) : null;
  const asked = OVER.some((name) => read(name) !== null);
  useDropDeadLink(needs.state.kind === "ready" && asked && open === null, over.close);
  return {
    shown,
    open,
    chosen,
    close: over.close,
    /** Shows a map with nothing open over it and nothing chosen on it. */
    show: (id: string) => {
      chosen.leave();
      whole.turn({ map: id });
    },
    add: () => over.open({ new: "1" }),
    hrefOf: ({ id }: TeamMap): string => over.href({ edit: id }),
    openPin: (id: string) => over.open({ pin: id }),
    /** Starts a pin at this place of the shown map. */
    startPin: (at: Spot) => over.open({ pin: NEW, at: written(at) }),
    /** The sponsor whose booth a link from their page brings along, until it is in somebody's hand. */
    booth: handed.read("booth"),
    boothTaken: () => handed.turn({}),
  };
}

export type OpenMap = ReturnType<typeof useOpenMap>;
