"use client";

import {
  pictureIdsIn,
  previewBodies,
  type Language,
  type PreviewAnswers,
  type PreviewStanding,
  type PreviewTeam,
} from "@questify/shared";
import { useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { startBeat } from "#src/lib/beat.ts";
import { createPhone, phoneAddress } from "#src/lib/phone-line.ts";
import { askForPicture, pictureBook } from "#src/lib/phone-pictures.ts";

/** How often the links of the pictures are looked through; each lasts five minutes. */
const RENEW_MS = 60_000;

const NO_PICTURES: PreviewTeam["pictures"] = {};

type Input = Readonly<{
  /** The dashboard's language, which the phone starts in. */
  language: Language;
  organizerId: string;
  eventId: string;
  /** The event with the draft on the page laid over it; undefined until it is read. */
  team: PreviewTeam | undefined;
}>;

/** What the player is told: the team's own data at a standing, with the pictures it names. */
function useAnswers(
  { organizerId, eventId, team }: Input,
  standing: PreviewStanding,
): PreviewAnswers | undefined {
  const [pictures, setPictures] = useState(NO_PICTURES);
  // Typing stays quick: the phone follows a moment behind the field.
  const shown = useDeferredValue(team);
  const answers = useMemo(
    () => shown && previewBodies({ ...shown, pictures }, standing, new Date()),
    [shown, pictures, standing],
  );
  const book = useMemo(
    () => pictureBook((id) => askForPicture({ organizerId, eventId }, id), setPictures),
    [organizerId, eventId],
  );
  useEffect(() => book.want(pictureIdsIn(answers)), [book, answers]);
  useEffect(() => startBeat(book.renew, RENEW_MS), [book]);
  return answers;
}

/** True once the page itself is done: the phone is the heaviest thing on it and must not hold it up. */
function useIdle(): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    // Safari has no `requestIdleCallback`.
    if (typeof window.requestIdleCallback !== "function") {
      const timer = setTimeout(() => setIdle(true), 200);
      return () => clearTimeout(timer);
    }
    const asked = window.requestIdleCallback(() => setIdle(true), { timeout: 1500 });
    return () => window.cancelIdleCallback(asked);
  }, []);
  return idle;
}

/**
 * The live phone of one event (FR-1022): the player app itself, told what a player would be told from what is on this page.
 * Every change of `team` is on it at once, unsaved ones too. `ui` parts draw it with `PhoneFrame`; whatever edits the
 * event brings it to the right screen with `open` and plays the celebration with `celebrate`, before it is ready too.
 */
export function usePhone(input: Input) {
  const { eventId } = input;
  const [language, setLanguage] = useState(input.language);
  const [standing, setStanding] = useState<PreviewStanding>("first");
  const [attempt, setAttempt] = useState(0);
  const [phone] = useState(createPhone);
  const [presses, setPresses] = useState(0);
  const plays = useDeferredValue(presses);
  const answers = useAnswers(input, standing);
  const { line, screen } = useSyncExternalStore(phone.subscribe, phone.now, phone.now);
  useEffect(() => phone.listen(window, setLanguage), [phone]);
  useEffect(() => phone.bring(answers), [phone, answers]);
  // After the answers, which are as late as this: a style picked a moment ago is the one that plays.
  useEffect(() => {
    if (plays > 0) phone.celebrate();
  }, [phone, plays]);
  return {
    language,
    setLanguage,
    standing,
    setStanding,
    line,
    screen,
    open: phone.open,
    celebrate: () => setPresses((count) => count + 1),
    retry: () => setAttempt((count) => count + 1),
    /** The frame of `PhoneFrame`; another key is another page, started from the beginning. */
    frame: {
      awake: useIdle(),
      key: `${language}.${attempt}`,
      src: phoneAddress(eventId, language),
      ref: phone.stand,
      loaded: phone.loaded,
    },
  };
}

export type LivePhone = ReturnType<typeof usePhone>;
