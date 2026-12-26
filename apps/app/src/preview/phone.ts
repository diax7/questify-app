import { PREVIEW_QUERY, type PreviewAnswers } from "@questify/shared";
import { DIRECTION_KEY, LANGUAGE_KEY } from "#src/i18n/preference.ts";
import { createBridge, type Bridge } from "#src/preview/bridge.ts";
import { previewFetch, type AnswerBook } from "#src/preview/fetch.ts";
import { keepFocusOutside } from "#src/preview/focus.ts";
import { keepHistoryInside } from "#src/preview/history.ts";
import { createLive } from "#src/preview/live.ts";
import type { Page } from "#src/preview/page.ts";
import { memoryStorage } from "#src/preview/storage.ts";

/** This page as the live phone in the organizer's dashboard. */
export type LivePhone = Bridge &
  Readonly<{
    eventId: string;
    /** What the player is told, as soon as the dashboard has said it. */
    answers: () => Promise<PreviewAnswers>;
    /** Closes the sheet that lies over the screen, as the Escape key of a keyboard does. */
    closeSheet: () => void;
  }>;

const own = (value: unknown) => ({ configurable: true, writable: true, value });

/** Longer than any read of the app takes to end once it has its answer. */
const SETTLED_MS = 150;

/**
 * `app` is the player app as always. `preview` is the page the organizer's dashboard holds in a frame: the server gives it
 * no origin, no storage and no address to call (`apps/web/src/lib/security-headers.ts`). `alone` is that same address
 * opened by itself, where nobody would tell it anything.
 */
function modeOf(window: Page): "app" | "preview" | "alone" {
  // A test and an old browser may have no address at all.
  const query = new URLSearchParams(window.location?.search);
  if (query.get(PREVIEW_QUERY.mark) !== PREVIEW_QUERY.on) return "app";
  return (window.parent as unknown) === window ? "alone" : "preview";
}

type ComeBack = Pick<AnswerBook, "lookingAgain"> & Readonly<{ changed: (news: boolean) => void }>;

/** Keeps what the dashboard sends, for whoever asks, and says when it has changed. */
function answerBook(bridge: Bridge, { changed, lookingAgain }: ComeBack): AnswerBook {
  const live = createLive();
  let given: PreviewAnswers | undefined;
  const waiting = new Set<(answers: PreviewAnswers) => void>();
  bridge.listen((message) => {
    if (message.type !== "answers") return;
    given = message.answers;
    for (const tell of waiting) tell(given);
    waiting.clear();
    changed(live.hear(given));
  });
  const next = () => new Promise<PreviewAnswers>((resolve) => void waiting.add(resolve));
  const answers = () => (given === undefined ? next() : Promise.resolve(given));
  return { next, answers, lookingAgain, headers: live.headers };
}

/**
 * Tells the app that a person came back to it, so that every open screen reads again, in place. A read that was already on
 * its way still brings the answers from before, and the app starts no second one beside it: so once more when the
 * changes have stopped. What is live it asks for by the clock, and anew only after a person was away: with `news` of that
 * they leave and are back in one go.
 */
function comeBack(window: Page): ComeBack {
  let later: ReturnType<typeof setTimeout> | undefined;
  let telling = false;
  const { document } = window;
  const turn = () => void document.dispatchEvent(new window.Event("visibilitychange"));
  const leave = () => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    turn();
    Reflect.deleteProperty(document, "visibilityState");
  };
  const tell = () => {
    telling = true;
    turn();
    // The screens ask within this very task.
    setTimeout(() => (telling = false));
  };
  const changed = (news: boolean) => {
    clearTimeout(later);
    later = setTimeout(tell, SETTLED_MS);
    if (news) leave();
    tell();
  };
  return { changed, lookingAgain: () => telling };
}

/**
 * Puts the preview under the app before any of it runs: a storage in memory that already knows the language, a history
 * inside the frame, the focus left where it is, and a `fetch` that never leaves the page. The app above stays the real one
 * and knows none of it.
 * Undefined for the app as always; the preview's address opened by itself goes on to the app.
 */
export function startPreview(window: Page): LivePhone | undefined {
  const mode = modeOf(window);
  if (mode === "alone") window.location.replace(window.location.pathname);
  if (mode !== "preview") return undefined;
  const bridge = createBridge(window);
  const book = answerBook(bridge, comeBack(window));
  const asked = new URLSearchParams(window.location.search).get(PREVIEW_QUERY.language);
  const language = asked === "ar" ? "ar" : "en";
  Object.defineProperties(window, {
    localStorage: own(memoryStorage({ [LANGUAGE_KEY]: language, [DIRECTION_KEY]: language })),
    sessionStorage: own(memoryStorage()),
    fetch: own(previewFetch(book)),
  });
  keepHistoryInside(window);
  keepFocusOutside(window);
  bridge.say({ type: "hello" });
  const escape = () => Object.assign(new window.Event("keyup"), { key: "Escape" });
  return {
    ...bridge,
    answers: book.answers,
    // The address is `/play/event/{id}`, and stays that: the phone's own steps are inside it.
    eventId: window.location.pathname.split("/").at(-1) ?? "",
    closeSheet: () => void window.document.dispatchEvent(escape()),
  };
}
