"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { BeforeLaunch } from "#src/components/overview/BeforeLaunch.tsx";
import type { Own } from "#src/components/overview/EventHead.tsx";
import { LiveNow } from "#src/components/overview/LiveNow.tsx";
import { LookStep } from "#src/components/overview/LookStep.tsx";
import { NotRead } from "#src/components/overview/NotRead.tsx";
import { WrapUp } from "#src/components/overview/WrapUp.tsx";
import { FACE, showsLook } from "#src/lib/overview.ts";
import { useHeld } from "#src/lib/use-held.ts";
import { useStepFocus } from "#src/lib/use-step-focus.ts";

const FACES = { before: BeforeLaunch, live: LiveNow, after: WrapUp } as const;

/**
 * A new event is opened with `?made=1`, in the place of the form that made it. That becomes two steps of the browser's
 * history, the event and over it its look, so Back leads to the new event and never to a second form.
 */
function useMade(made: boolean, pathname: string): void {
  const told = useRef(false);
  useEffect(() => {
    if (made && !told.current) {
      told.current = true;
      window.history.replaceState(null, "", pathname);
      window.history.pushState(null, "", `${pathname}?step=look`);
    }
  }, [made, pathname]);
}

/**
 * The page of an event that could be read, with one of its three faces. The clock can start or end the event at any moment,
 * but never under a drawer: somebody may be writing in it, so the page turns once it is closed.
 */
function Standing({ held, ...own }: Own & Readonly<{ held: boolean }>) {
  const face = useHeld(FACE[own.facts.statusNow], held);
  useStepFocus(face);
  const Page = FACES[face];
  return <Page {...own} />;
}

/**
 * The event's own page (docs/design/WEB_PARTS.md): what is missing before it starts, what happens and who needs somebody
 * while it runs, who won and what is left after it. A new event shows the last step of its making first.
 */
export function EventHome() {
  const info = useEventInfo();
  const pathname = usePathname();
  const asked = useSearchParams();
  const made = asked.has("made");
  const look = showsLook(asked, info?.facts ?? null);
  useMade(made, pathname);
  useStepFocus(look ? "look" : "event");
  if (info === null) {
    return null;
  }
  if (info.facts === null) {
    return <NotRead info={info} />;
  }
  const own = { info, facts: info.facts };
  return look ? <LookStep {...own} /> : <Standing {...own} held={asked.has("edit")} />;
}
