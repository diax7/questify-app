"use client";

import type { TeamMap } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { useAddress } from "#src/ui/address.tsx";

/**
 * The pin somebody looks at: on the map and in the list of its pins it is one choice. A link can bring it along (`on`),
 * and the address follows it, so a reload keeps it. A pin whose drawer is open (`opened`) is the chosen one. `listed`
 * says whether the list is open.
 */
export function useChosenPin(maps: readonly TeamMap[], opened: string | null) {
  const { read, turn } = useAddress(["on"]);
  const [picked, setPicked] = useState(read("on"));
  const [listed, setListed] = useState(picked !== null);
  // A new pin is lifted once it is saved: the address may be another one by then.
  const now = useRef(turn);
  useEffect(() => {
    now.current = turn;
  });
  const lift = (id: string | null) => {
    setPicked(id);
    now.current(id === null ? {} : { on: id });
  };
  const asked = opened ?? picked;
  const map = maps.find(({ pins }) => pins.some(({ id }) => id === asked));
  return {
    /** Nothing for a pin that is gone. */
    id: map === undefined ? null : asked,
    map,
    listed,
    lift,
    /** Lifts it and shows it in the list. */
    choose: (id: string) => {
      setListed(true);
      lift(id);
    },
    /** Another map is shown, whose address says nothing of a pin. */
    leave: () => setPicked(null),
    list: () => setListed(true),
    /** Without its list nothing is chosen any more. */
    unlist: () => {
      setListed(false);
      lift(null);
    },
  };
}

export type ChosenPin = ReturnType<typeof useChosenPin>;
