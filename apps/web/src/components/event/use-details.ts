"use client";

import { useEffect, useRef, useState } from "react";
import { useFormSave } from "#src/components/event/use-form-save.ts";
import { eventApi, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import {
  EVERY_FIELD,
  detailsOf,
  movedAlong,
  openTo,
  problemsOf,
  sentOf,
  type DetailField,
  type Details,
} from "#src/lib/event-details.ts";
import {
  asksDatesNext,
  refusedField,
  saveQuestion,
  type SaveQuestion,
} from "#src/lib/event-form-rules.ts";
import {
  draftOf,
  editBodyOf,
  hasUnsavedEdits,
  readEvent,
  type EventView,
} from "#src/lib/events.ts";
import { shownProblems } from "#src/lib/shown-problems.ts";
import { focusFirst } from "#src/ui/focus-first.ts";

const NONE: ReadonlySet<DetailField> = new Set();

/**
 * The state of the Details form: the event as it is saved, what was typed over it, and what is wrong with that. A field
 * is checked when it is left and when Save is pressed. A save that changes who can join, or when the event runs, asks
 * first (FR-1820, FR-1031). When the event is read again, what was typed stays over it and nothing else.
 */
export function useDetails(info: EventInfo, read: EventView, again: () => Promise<void>) {
  const [{ event, typed }, setState] = useState(() => ({ event: read, typed: detailsOf(read) }));
  useEffect(
    () =>
      setState((state) =>
        state.event === read
          ? state
          : { event: read, typed: movedAlong(state.typed, state.event, read) },
      ),
    [read],
  );
  const [seen, setSeen] = useState(NONE);
  const [asking, setAsking] = useState<SaveQuestion | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const start = (from: EventView) => {
    setState({ event: from, typed: detailsOf(from) });
    setSeen(NONE);
  };
  const { saving, savedAt, refused, forget, save } = useFormSave(info.language, {
    method: "PATCH",
    path: eventApi(info),
    read: readEvent,
    refusedIn: refusedField,
    keep: start,
    again,
  });
  const details = openTo(typed, event);
  const sent = sentOf(details, event);
  const found = problemsOf(typed, event);
  const send = () => {
    setAsking(null);
    if (form.current !== null) {
      void save(form.current, editBodyOf(sent, draftOf(event)));
    }
  };
  return {
    event,
    details,
    problems: { ...refused, ...shownProblems(found, seen) },
    unsaved: hasUnsavedEdits(sent, event),
    saving,
    savedAt,
    asking,
    change: (patch: Partial<Details>) => {
      setState((state) => ({ ...state, typed: { ...state.typed, ...patch } }));
      forget();
    },
    left: (field: DetailField) => setSeen((before) => new Set([...before, field])),
    discard: () => {
      start(event);
      forget();
    },
    submit: (submitted: HTMLFormElement) => {
      form.current = submitted;
      setSeen(EVERY_FIELD);
      const question = saveQuestion(details, event);
      if (Object.keys(found).length > 0) {
        focusFirst(submitted);
      } else if (question === null) {
        send();
      } else {
        setAsking(question);
      }
    },
    cancel: () => setAsking(null),
    /** An answer about who can join leads to the one about the times, when both changed. */
    confirm: () => (asksDatesNext(asking, details, event) ? setAsking("dates") : send()),
  };
}
