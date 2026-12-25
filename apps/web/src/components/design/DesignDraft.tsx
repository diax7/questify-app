"use client";

import type { Language, PreviewLook, PreviewPlace } from "@questify/shared";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { eventApi, eventPages } from "#src/components/organizer/EventScope.tsx";
import { usePhone, type LivePhone } from "#src/components/phone/usePhone.ts";
import { usePhoneSource, type PhoneRead } from "#src/components/phone/usePhoneSource.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  changedParts,
  firstFault,
  heldFrom,
  languageOf,
  refusedWord,
  saveAtOnce,
  sendParts,
  stillWrong,
  tabOf,
  withChange,
  withKept,
  withoutChanges,
  type DesignChange,
  type DesignDraft,
  type DesignFault,
  type DesignFound,
  type DesignHeld,
  type DesignSaved,
} from "#src/lib/design-draft.ts";
import { refusalText } from "#src/lib/design-refusal.ts";
import type { PhoneSource } from "#src/lib/phone-team.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** One event and the language its team reads the page in. */
type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** What stands around the Design pages before and after the event is read. */
export type DesignFrame = Place &
  Readonly<{
    read: PhoneRead["kind"];
    retry: () => void;
    /** Every choice is saved as it is made, where the others wait for a press on Save. */
    atOnce: boolean;
    phone: LivePhone;
    /** The phone is open over the page, on a window with no room beside the form. */
    sheet: boolean;
    showSheet: (open: boolean) => void;
    /** What a screen reader was told last. */
    told: string;
  }>;

/** The one draft behind the Design pages: what every panel reads, and the one way to change it. */
export type Design = Readonly<{
  language: Language;
  source: PhoneSource;
  draft: DesignDraft;
  /** The event is archived: its look can be read and no longer changed. */
  closed: boolean;
  unsaved: boolean;
  saving: boolean;
  /** When the server last took a whole save on this visit. */
  savedAt: Date | null;
  /** What the last press on Save found wrong, until it is put right. */
  fault: DesignFault | null;
  /** The same for the page that puts the focus into the field: a new press is a new one. */
  found: DesignFound | null;
  /** The last one whose field has had the focus, so coming back to a page does not take it there again. */
  pointed: RefObject<DesignFound | null>;
  /** Changes parts of the draft, and shows on the phone where the change is seen. */
  change: (change: DesignChange, seenOn?: PreviewPlace) => void;
  save: () => void;
  discard: () => void;
  /** Says something to a screen reader alone, like where a moved row stands now. */
  tell: (words: string) => void;
  phone: LivePhone;
}>;

const FrameContext = createContext<DesignFrame | null>(null);
const DesignContext = createContext<Design | null>(null);

function used<T>(value: T | null): T {
  if (value === null) {
    throw new Error("The Design pages stand inside DesignCenter");
  }
  return value;
}

export const useDesignFrame = (): DesignFrame => used(useContext(FrameContext));

/** The draft, inside a panel: a panel is drawn once the event is read. */
export const useDesign = (): Design => used(useContext(DesignContext));

/** The draft where it may not be there yet: a page's menu. */
export const useDesignWhenRead = (): Design | null => useContext(DesignContext);

/**
 * The draft. Until the first change it is the event's look as it was read, so a second reading may still improve it. It is
 * kept beside what is drawn as well: a save on its way and an Undo pressed late go on when the page has been left.
 */
function useHeld(look: PreviewLook | undefined) {
  const [touched, setTouched] = useState<DesignHeld | null>(null);
  const latest = useRef<DesignHeld | null>(null);
  const read = useMemo(() => (look === undefined ? null : heldFrom(look)), [look]);
  const now = (): DesignHeld | null => latest.current ?? read;
  return {
    held: touched ?? read,
    now,
    turn: (step: (held: DesignHeld) => DesignHeld): void => {
      const from = now();
      if (from === null) return;
      latest.current = step(from);
      setTouched(latest.current);
    },
  };
}

type Held = ReturnType<typeof useHeld>;

/** While a choice is on its way to the server, the browser asks before the tab closes. */
function useStay(on: boolean): void {
  useEffect(() => {
    if (!on) return undefined;
    const stay = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [on]);
}

/** How this center saves, and how it brings up the language of a box that is wrong. */
type Manner = Readonly<{ atOnce: boolean; speak: (language: Language) => void }>;

/**
 * Changing and saving. A press on Save shows what is wrong where it is, before anything is sent; then the changed parts go
 * one after another. A page that saves `atOnce` has no words on it to put right: what the server refuses is said, and taken
 * back.
 */
function useSave(place: Place, { now, turn }: Held, { atOnce, speak }: Manner) {
  const t = useTranslator(place.language);
  const toast = useToast();
  const router = useRouter();
  const segment = useSelectedLayoutSegment();
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [found, setFound] = useState<DesignFound | null>(null);
  const pointed = useRef<DesignFound | null>(null);
  const underWay = useRef(false);
  useStay(atOnce && saving);

  const point = (fault: DesignFault, draft: DesignDraft) => {
    setFound({ fault, draft });
    const spoken = languageOf(fault);
    if (spoken !== null) speak(spoken);
    const tab = tabOf(fault);
    if (tab !== segment) router.push(`${eventPages(place)}/${tab}`);
  };
  const report = (back: DesignSaved, sent: DesignDraft, before: DesignDraft) => {
    const word = atOnce ? null : refusedWord(back);
    if (back.refused.length === 0) {
      setFound(null);
      setSavedAt(new Date());
      toast.saved(atOnce ? () => change(() => before) : undefined);
    } else if (word !== null) {
      point(word, sent);
    } else {
      const text = refusalText(back, place.language, t);
      if (text !== null) toast.failed(text);
    }
  };
  const send = async ({ draft, saved }: DesignHeld) => {
    const parts = changedParts(saved, draft);
    const fault = atOnce ? null : firstFault(draft, parts);
    if (fault !== null) {
      point(fault, draft);
      return;
    }
    if (parts.length === 0) return;
    setSaving(true);
    const back = await sendParts(draft, parts, (part, body) =>
      requestJson("PUT", `${eventApi(place)}/${part}`, body),
    );
    setSaving(false);
    turn((held) => withKept(held, draft, back.kept));
    report(back, draft, saved);
  };
  const sendAtOnce = async () => {
    if (underWay.current) return;
    underWay.current = true;
    await saveAtOnce({ now, turn }, send);
    underWay.current = false;
  };
  function change(next: DesignChange): void {
    turn((held) => withChange(held, next));
    if (atOnce) void sendAtOnce();
  }
  const save = () => {
    const held = now();
    if (held !== null && !saving) void send(held);
  };
  return { saving, savedAt, found, pointed, save, change };
}

/** The draft with everything a panel does to it; null until the event is read. */
function useDesignValue(place: Place, source: PhoneSource | undefined, held: Held, manner: Manner) {
  const { saving, savedAt, found, pointed, save, change } = useSave(place, held, manner);
  const [told, tell] = useState("");
  const now = held.held;
  const base =
    source === undefined || now === null
      ? null
      : {
          language: place.language,
          source,
          draft: now.draft,
          closed: source.event.statusNow === "archived",
          unsaved: changedParts(now.saved, now.draft).length > 0,
          fault: found !== null && stillWrong(found, now.draft) ? found.fault : null,
          saving,
          savedAt,
          found,
          pointed,
          save,
          discard: () => held.turn(withoutChanges),
          tell,
        };
  return { base, told, change };
}

/**
 * Everything that changes how an event looks and speaks (FR-1023, FR-1749, FR-1843): three pages, one draft, one phone that
 * never starts again between them, and one Save. It stands in the pages' layout, so going from one to the other keeps it.
 * The last step of a new event has it `atOnce`: there every choice is saved as it is made.
 */
export function DesignCenter({
  children,
  atOnce = false,
  ...place
}: Place & Readonly<{ atOnce?: boolean; children: ReactNode }>) {
  const { read, retry } = usePhoneSource(eventApi(place));
  const source = read.kind === "ready" ? read.source : undefined;
  const held = useHeld(source?.team.look);
  const look = held.held?.shown;
  const team = useMemo(
    () => (source === undefined || look === undefined ? undefined : { ...source.team, look }),
    [source, look],
  );
  const phone = usePhone({ ...place, team });
  const [sheet, showSheet] = useState(useSelectedLayoutSegment() === "preview");
  const { base, told, change } = useDesignValue(place, source, held, {
    atOnce,
    speak: phone.setLanguage,
  });
  const design: Design | null = base && {
    ...base,
    phone,
    change: (next, seenOn) => {
      change(next);
      if (seenOn !== undefined) phone.open(seenOn);
    },
  };
  return (
    <FrameContext.Provider
      value={{ ...place, read: read.kind, retry, atOnce, phone, sheet, showSheet, told }}
    >
      <DesignContext.Provider value={design}>{children}</DesignContext.Provider>
    </FrameContext.Provider>
  );
}
