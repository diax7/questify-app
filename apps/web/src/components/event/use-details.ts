"use client";

import { useEffect, useRef, useState } from "react";
import { useFormSave } from "#src/components/event/use-form-save.ts";
import { eventApi, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import {
  EVERY_FIELD,
  detailsOf,
  openTo,
  problemsOf,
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
 * first (FR-1820, FR-1031).
 */
export function useDetails(info: EventInfo, read: EventView, again: () => Promise<void>) {
  const [event, setEvent] = useState(read);
  useEffect(() => setEvent(read), [read]);
  const [typed, setTyped] = useState<Details>(() => detailsOf(read));
  const [seen, setSeen] = useState(NONE);
  const [asking, setAsking] = useState<SaveQuestion | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const start = (from: EventView) => {
    setEvent(from);
    setTyped(detailsOf(from));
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
  const found = problemsOf(typed, event);
  const send = () => {
    setAsking(null);
    if (form.current !== null) {
      void save(form.current, editBodyOf(details, draftOf(event)));
    }
  };
  return {
    event,
    details,
    problems: { ...refused, ...shownProblems(found, seen) },
    unsaved: hasUnsavedEdits(details, event),
    saving,
    savedAt,
    asking,
    change: (patch: Partial<Details>) => {
      setTyped((before) => ({ ...before, ...patch }));
      forget();
    },
    left: (field: DetailField) => setSeen((before) => new Set([...before, field])),
    discard: () => {
      start(event);
      forget();
    },
    submit: (sent: HTMLFormElement) => {
      form.current = sent;
      setSeen(EVERY_FIELD);
      const question = saveQuestion(details, event);
      if (Object.keys(found).length > 0) {
        focusFirst(sent);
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
