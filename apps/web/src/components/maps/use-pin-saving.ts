"use client";

import type { Language, TeamMap, TeamMapPin } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { useLiveChange } from "#src/components/organizer/use-live-change.tsx";
import { sameSpot, type Spot } from "#src/lib/map-board.ts";
import { mapInAnswer } from "#src/lib/map-form.ts";
import type { Unplaced } from "#src/lib/map-unplaced.ts";
import { pinBody, pinTyped } from "#src/lib/pin-form.ts";
import type { PostResult } from "#src/lib/post-json.ts";

type Places = Readonly<Record<string, Spot>>;

const without = (places: Places, key: string): Places =>
  Object.fromEntries(Object.entries(places).filter(([other]) => other !== key));

/** The pin that was not on the map before. */
const added = (answer: PostResult | null, before: readonly TeamMapPin[]): string | undefined =>
  answer === null
    ? undefined
    : mapInAnswer(answer.body)?.pins.find(({ id }) => before.every((pin) => pin.id !== id))?.id;

/** The map somebody works on, and how it is read again. */
export type Saves = Readonly<{
  language: Language;
  api: string;
  map: TeamMap;
  refresh: () => Promise<void>;
}>;

/**
 * Saves where a pin of one map was put. It stands there from the first moment, and goes back to where it was when it is
 * refused or not wanted after all; `ended` then hears the id of a pin that was made, or nothing.
 */
export function usePinSaving({ language, api, map, refresh }: Saves) {
  const { apply, dialog } = useLiveChange(language, api);
  const [put, setPut] = useState<Places>({});
  const latest = useRef(put);
  const draw = (places: Places) => {
    latest.current = places;
    setPut(places);
  };
  // "Undo" may be pressed after the pin was edited.
  const pins = useRef(map.pins);
  useEffect(() => {
    pins.current = map.pins;
  });
  const path = `/maps/${map.id}/pins`;

  /** Draws it at its new place until the maps say so too. */
  const settling = (key: string, at: Spot) => {
    draw({ ...latest.current, [key]: at });
    return async (answer: PostResult | null): Promise<void> => {
      if (answer !== null) {
        await refresh();
      }
      // It may have been moved once more meanwhile.
      if (latest.current[key] === at) {
        draw(without(latest.current, key));
      }
    };
  };
  const move = (id: string, { x, y }: Spot) => {
    const pin = pins.current.find((one) => one.id === id);
    const from = latest.current[id] ?? pin;
    if (pin === undefined || from === undefined || sameSpot(from, { x, y })) {
      return;
    }
    const settled = settling(id, { x, y });
    apply({
      asked: { method: "PUT", path: `${path}/${id}`, payload: pinBody({ ...pinTyped(pin), x, y }) },
      // Taken back, it stands where it was at once.
      back: () => void move(id, from),
      settled: (answer) => void settled(answer),
    });
  };
  const place = (
    { key, pin }: Unplaced,
    { x, y }: Spot,
    ended: (id: string | undefined) => void,
  ) => {
    const before = pins.current;
    const settled = settling(key, { x, y });
    apply({
      asked: { method: "POST", path, payload: pinBody({ ...pin, x, y }) },
      back: (answer) => ({ method: "DELETE", path: `${path}/${added(answer, before)}` }),
      settled: (answer) => void settled(answer).then(() => ended(added(answer, before))),
    });
  };
  return { put, move, place, dialog };
}
