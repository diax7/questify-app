"use client";

import { useEffect, useRef } from "react";
import type { PlayerQuestion } from "#src/lib/console-search.ts";

/*
 * A player looked for in the console's menu, handed to the Players page in memory. A phone number or an email never
 * goes into an address: it would stay in the browser's history and in the logs.
 */

const ASKED = "questify:find-player";
/** A search nobody came for is forgotten, so opening Players much later starts empty. */
const KEPT_MS = 60_000;

let waiting: Readonly<{ question: PlayerQuestion; at: number }> | null = null;

/** Leaves a search for the Players page: it runs at once when that page is open, and otherwise when it opens. */
export function askForPlayer(question: PlayerQuestion): void {
  waiting = { question, at: Date.now() };
  window.dispatchEvent(new Event(ASKED));
}

function takeAsked(): PlayerQuestion | null {
  const asked = waiting;
  waiting = null;
  return asked !== null && Date.now() - asked.at < KEPT_MS ? asked.question : null;
}

/** Hears the searches left for this page, the one from before it opened first. Returns the way to stop. */
export function onAskedPlayer(find: (question: PlayerQuestion) => void): () => void {
  const take = () => {
    const question = takeAsked();
    if (question !== null) {
      find(question);
    }
  };
  take();
  window.addEventListener(ASKED, take);
  return () => window.removeEventListener(ASKED, take);
}

/** Runs `find` with a player the menu's search asked for. */
export function useAskedPlayer(find: (question: PlayerQuestion) => void): void {
  const latest = useRef(find);
  useEffect(() => {
    latest.current = find;
  });
  useEffect(() => onAskedPlayer((question) => latest.current(question)), []);
}
