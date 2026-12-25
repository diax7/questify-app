"use client";

import type { Language } from "@questify/shared";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { eventApi, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { entriesOf, type AudienceEntry, type AudienceView } from "#src/lib/audience.ts";
import { MOST_QUESTIONS } from "#src/lib/join-questions.ts";
import { readJoinSetup, type JoinField, type JoinSetup } from "#src/lib/joining.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { useToast } from "#src/ui/Toast.tsx";

export type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** How people join the event, as it is now; an archived event's is only read. */
export function useJoinSetup(place: Place) {
  const api = eventApi(place);
  const read = useEventRead(`${api}/join`, readJoinSetup, api);
  const setup = read.state.kind === "ready" ? read.state.value : undefined;
  const changes = useEventInfo()?.facts?.statusNow !== "archived";
  return { api, read, setup, changes };
}

/** The drawers that are not about one thing of a list, by their name in the address. */
type Named = "domains" | "welcome" | "names" | "guests" | "limit";

const NO_FIELDS: readonly JoinField[] = [];
const NO_ENTRIES: readonly AudienceEntry[] = [];

/** Which of the named drawers this page can open now: one about something fixed or not there yet has none. */
function namedIn(
  editing: string | null,
  setup: JoinSetup,
  view: AudienceView | undefined,
): Named | null {
  switch (editing) {
    case "domains":
    case "names":
      return editing;
    case "welcome":
      return setup.welcomeLocked ? null : editing;
    case "guests":
    case "limit":
      return view === undefined ? null : editing;
    default:
      return null;
  }
}

/** What the address names among all that this page can open now. */
function useNamed(
  setup: JoinSetup | undefined,
  view: AudienceView | undefined,
  { editing, adding }: Pick<ReturnType<typeof useDrawerAddress>, "editing" | "adding">,
) {
  const question = useOpened(setup?.fields ?? NO_FIELDS, editing);
  const entry = useOpened(view === undefined ? NO_ENTRIES : entriesOf(view), editing);
  const named = setup === undefined ? null : namedIn(editing, setup, view);
  const asks = adding && setup !== undefined && setup.fields.length < MOST_QUESTIONS;
  return { question, entry, named, asks };
}

/**
 * The one drawer the address opens, and what follows its answer. `view` is who sees what, once it was read; the guided
 * setup shows neither that nor the guest list and leaves it out. `settled`: everything a link can name has been read.
 */
export function useJoinDrawer(
  { setup, changes }: Pick<ReturnType<typeof useJoinSetup>, "setup" | "changes">,
  view: AudienceView | undefined,
  settled: boolean,
) {
  const drawers = useDrawerAddress();
  const { editing, adding, close } = drawers;
  const { say } = useToast();
  const { asks, ...things } = useNamed(setup, view, drawers);
  const shown = changes && (asks || Object.values(things).some((one) => one !== null));
  const answered = useAnswered(shown, close);
  useDropDeadLink(settled && (adding || editing !== null) && !shown, close);
  const done = (says: string) => (shown ? answered({ says }) : say(says));
  return { drawers, asks, ...things, shown, done };
}

export type JoinDrawer = ReturnType<typeof useJoinDrawer>;
