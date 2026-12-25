"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { allOf } from "#src/components/organizer/Awaited.tsx";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { foundIn, readCodes, signAt, stageShown, type PrintedCode } from "#src/lib/qr-codes.ts";
import type { CategoryView } from "#src/lib/quests.ts";
import { readQuestList } from "#src/lib/room.ts";
import { unprintedOf } from "#src/lib/scan-places.ts";
import { useListFilter } from "#src/ui/ListToolbar.tsx";

/** Brings a sign, or the line of a quest without one, into the middle of the window, with the focus on it. */
function leadTo(at: string): void {
  const line = document.getElementById(at)?.closest("li") ?? null;
  line?.scrollIntoView({ block: "center" });
  // A sign takes the focus itself; a line has it on its first link.
  const target = line?.id === at ? line : line?.querySelector("a");
  target?.focus({ preventScroll: true });
}

/** An address that names a code leads to it, once: the codes come after the page, so the browser cannot do it. */
function useAskedSign(codes: readonly PrintedCode[], ready: boolean): void {
  const led = useRef(false);
  useEffect(() => {
    if (!ready || led.current) {
      return;
    }
    led.current = true;
    const at = signAt(codes, window.location.hash);
    if (at !== null) {
      leadTo(at);
    }
  }, [codes, ready]);
}

const NO_CODES: readonly PrintedCode[] = [];
const NO_STAGES: readonly CategoryView[] = [];

/** The event's codes and the scan quests that have none to print, and those of both that a stage and a search leave. */
export function useCodes(place: Place) {
  const api = eventApi(place);
  const printed = useEventRead(`${api}/codes`, readCodes, api);
  const quests = useEventRead(`${api}/quests`, readQuestList, api);
  const list = useListFilter();
  const read = allOf(printed, quests);
  const codes = printed.state.kind === "ready" ? printed.state.value : NO_CODES;
  const stages = quests.state.kind === "ready" ? quests.state.value.categories : NO_STAGES;
  useAskedSign(codes, read.state.kind === "ready");
  const filter = { stage: stageShown(codes, list.show), query: list.query };
  return {
    read,
    list,
    codes,
    found: foundIn(codes, filter),
    unprinted: foundIn(unprintedOf(stages), filter),
  };
}

/** Prints the signs on the page, or one of them alone. */
export function usePrint() {
  /** The one that is printed alone, by its id. Some phones print after the press, so it stays until the print is over. */
  const [alone, setAlone] = useState<string | null>(null);
  useEffect(() => {
    const over = () => setAlone(null);
    window.addEventListener("afterprint", over);
    return () => window.removeEventListener("afterprint", over);
  }, []);
  const print = (id: string | null) => {
    // What stands on the page at this very moment is what is printed.
    flushSync(() => setAlone(id));
    window.print();
  };
  return { alone, print };
}
