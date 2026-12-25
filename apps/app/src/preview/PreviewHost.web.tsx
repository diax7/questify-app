import { router, usePathname, useSegments } from "expo-router";
import { useEffect, useRef } from "react";
import { keyValueStore } from "#src/api/app-session.ts";
import { useOpenSheets } from "#src/components/sheet-count.ts";
import type { LivePhone } from "#src/preview/phone.ts";
import { screenAt, stepsTo, type Shown } from "#src/preview/places.ts";
import { noteTrail } from "#src/trail/trail-memory.ts";

/** The first screen draws itself within this once its answers are here. */
const DRAWN_MS = 60;

type Props = Readonly<{ phone: LivePhone | undefined }>;

/** The live phone's end of the line to the organizer's dashboard. It draws nothing, and in the app as always there is none. */
export function PreviewHost({ phone }: Props) {
  return phone === undefined ? null : <Line phone={phone} />;
}

/** What the phone shows now, for whoever asks later. */
function useShown(eventId: string): Readonly<{ current: Omit<Shown, "questId"> }> {
  const screen = screenAt(eventId, usePathname());
  const segments: readonly string[] = useSegments();
  const now = { screen, overBar: !segments.includes("(tabs)"), sheet: useOpenSheets() > 0 };
  const shown = useRef(now);
  shown.current = now;
  return shown;
}

/** Goes to the place the dashboard asks for. */
function useWays(phone: LivePhone): void {
  const { eventId } = phone;
  const shown = useShown(eventId);
  const asked = useRef<string | undefined>(undefined);
  useEffect(
    () =>
      phone.listen((message) => {
        if (message.type !== "open") return;
        const { place } = message;
        const { closeSheet, way } = stepsTo(
          eventId,
          { ...shown.current, questId: asked.current },
          place,
        );
        asked.current = place.questId;
        if (place.view === "list") void noteTrail(keyValueStore, eventId, { list: true });
        if (closeSheet) phone.closeSheet();
        if (way !== undefined) router[way.move](way.href);
      }),
    [phone, eventId, shown],
  );
}

/**
 * The phone is this event's alone. Wherever the app leaves an event for Questify's own Home, by a tap or because it takes an
 * answer for the event's end, there is nothing to show here: it comes back.
 */
function useWayBack(eventId: string): void {
  const outside = usePathname() === "/home";
  useEffect(() => {
    if (outside) router.replace(`/event/${eventId}`);
  }, [outside, eventId]);
}

function Line({ phone }: Readonly<{ phone: LivePhone }>) {
  const screen = screenAt(phone.eventId, usePathname());
  useWays(phone);
  useWayBack(phone.eventId);
  useEffect(() => phone.say({ type: "at", screen }), [phone, screen]);
  useEffect(() => {
    let drawn: ReturnType<typeof setTimeout> | undefined;
    // A timer and not a frame: a browser gives none to a frame that is outside its window.
    void phone.answers().then(() => {
      drawn = setTimeout(() => phone.say({ type: "ready" }), DRAWN_MS);
    });
    return () => clearTimeout(drawn);
  }, [phone]);
  return null;
}
