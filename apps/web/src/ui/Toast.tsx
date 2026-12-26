"use client";

import type { Language } from "@questify/shared";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { translatorFor } from "#src/lib/language.ts";
import { Notice } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import styles from "#src/ui/overlay.module.css";
import { placeOf } from "#src/ui/toast-place.ts";

/** How long a good message stays. One that says something went wrong stays until it is closed. */
export const TOAST_MS = 6000;

type Message = Readonly<{
  id: number;
  text: string;
  bad: boolean;
  undo: (() => void) | undefined;
  /** It stays until whoever said it takes it back. */
  stays: boolean;
  /** The outlets there were when it was said. */
  places: readonly string[];
}>;

export type Toaster = Readonly<{
  /** The server kept the change: "Saved", with Undo when the opposite call exists and nothing was asked before. */
  saved: (undo?: () => void) => void;
  /** Something else the server confirmed, in its own words. */
  say: (text: string, undo?: () => void) => void;
  /** The change was refused or lost: the reason, or "Could not save". It stays until it is closed. */
  failed: (reason?: string) => void;
  /** What was pressed takes a moment to come. Returns what ends that: it is there, or it could not be loaded. */
  loading: () => (there: boolean) => void;
  /** It is tried once more: what went wrong last time is not said any longer. */
  again: () => void;
  /**
   * Something is pressed that can be taken back: "Undo" of the press before it goes, so it is only ever about the last
   * one. The answer says whether this still is the last.
   */
  pressed: () => () => boolean;
}>;

type Board = Readonly<{
  language: Language;
  message: Message | null;
  close: () => void;
  /** The places a message can be drawn in, the last one on top: the page, then each dialog over it. */
  outlets: readonly string[];
  join: (outlet: string) => () => void;
  toaster: Toaster;
}>;

const ToastBoard = createContext<Board | null>(null);

/**
 * Keeps the page's one message. The shell holds it, so a message outlives the page that sent it (a new item saved, then
 * its list opened). A new message takes the place of the last.
 */
export function ToastProvider({
  language,
  children,
}: Readonly<{ language: Language; children: ReactNode }>) {
  const [message, setMessage] = useState<Message | null>(null);
  const [outlets, setOutlets] = useState<readonly string[]>([]);
  // The same list, for a message that is said before a dialog that has just opened is drawn again.
  const places = useRef(outlets);
  const count = useRef(0);
  const presses = useRef(0);
  const close = useCallback(() => setMessage(null), []);
  const join = useCallback((outlet: string) => {
    const change = (next: readonly string[]) => {
      places.current = next;
      setOutlets(next);
    };
    change([...places.current, outlet]);
    return () => change(places.current.filter((other) => other !== outlet));
  }, []);
  const toaster = useMemo<Toaster>(() => {
    const t = translatorFor(language);
    const put = (text: string, bad: boolean, undo?: () => void, stays = bad) => {
      count.current += 1;
      setMessage({ id: count.current, text, bad, undo, stays, places: places.current });
      return count.current;
    };
    return {
      saved: (undo) => void put(t("studio.toast.saved"), false, undo),
      say: (text, undo) => void put(text, false, undo),
      failed: (reason) => void put(reason ?? t("studio.toast.failed"), true),
      loading: () => {
        const mine = put(t("common.loading"), false, undefined, true);
        return (there) => {
          if (there) {
            setMessage((now) => (now?.id === mine ? null : now));
          } else {
            put(t("state.failed"), true);
          }
        };
      },
      again: () => setMessage((now) => (now?.bad === true ? null : now)),
      pressed: () => {
        presses.current += 1;
        const mine = presses.current;
        setMessage((now) => (now?.undo === undefined ? now : null));
        return () => presses.current === mine;
      },
    };
  }, [language]);
  const board = useMemo(
    () => ({ language, message, close, outlets, join, toaster }),
    [language, message, close, outlets, join, toaster],
  );
  return (
    <ToastBoard.Provider value={board}>
      {children}
      <ToastOutlet />
    </ToastBoard.Provider>
  );
}

/** Says what happened in one line at the bottom of the page. Only inside the shell, which holds the message. */
export function useToast(): Toaster {
  const board = useContext(ToastBoard);
  if (board === null) {
    throw new Error("useToast needs the shell's ToastProvider around the page");
  }
  return board.toaster;
}

/**
 * Where the message is drawn: once at the end of the page, and once in every dialog, because an open dialog shuts out
 * all that is outside it. Only one of them draws: the one on top, or the one something went wrong in (`placeOf`).
 */
export function ToastOutlet() {
  const id = useId();
  const board = useContext(ToastBoard);
  const join = board?.join;
  useLayoutEffect(() => join?.(id), [join, id]);
  if (board === null || board.message === null || placeOf(board.outlets, board.message) !== id) {
    return null;
  }
  return (
    <Toast
      key={board.message.id}
      language={board.language}
      message={board.message}
      close={board.close}
    />
  );
}

/** True from the frame after the first drawing on: a live region must be there before its words, or they go unheard. */
function useSettled(): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return settled;
}

/** What went wrong and what is done have their sign; what is still on its way has none. */
function Sign({ message: { bad, stays } }: Readonly<{ message: Message }>) {
  return stays && !bad ? null : <Icon name={bad ? "alert" : "check"} />;
}

/** One message. It waits while the pointer or the focus is on it, and gives the focus back when it is pressed away. */
function Toast({
  language,
  message,
  close,
}: Readonly<{ language: Language; message: Message; close: () => void }>) {
  const t = translatorFor(language);
  const settled = useSettled();
  const [held, setHeld] = useState(false);
  const cameFrom = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (message.stays || held) {
      return undefined;
    }
    const timer = setTimeout(close, TOAST_MS);
    return () => clearTimeout(timer);
  }, [message, held, close]);
  const leave = (then?: () => void) => {
    const back = cameFrom.current;
    close();
    if (back?.isConnected === true) {
      back.focus();
    }
    then?.();
  };
  return (
    <div className={styles.toasts} role={message.bad ? "alert" : "status"}>
      {settled ? (
        <div
          className={message.bad ? `${styles.toast} ${styles.toastBad}` : styles.toast}
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={(event) => {
            setHeld(true);
            cameFrom.current =
              outsideOf(event.currentTarget, event.relatedTarget) ?? cameFrom.current;
          }}
          onBlur={() => setHeld(false)}
        >
          <Sign message={message} />
          <span className={styles.toastText}>{message.text}</span>
          {message.undo === undefined ? null : (
            <button type="button" className={styles.toastUndo} onClick={() => leave(message.undo)}>
              {t("studio.toast.undo")}
            </button>
          )}
          {message.bad ? (
            <IconButton icon="close" label={t("common.close")} onClick={() => leave()} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The control the focus came from, when it came from outside the message. */
const outsideOf = (toast: HTMLElement, from: EventTarget | null): HTMLElement | null =>
  from instanceof HTMLElement && !toast.contains(from) ? from : null;

/**
 * The page's last problem and last notice, or that it is still loading, in the flow of the page. It is how the older
 * pages speak; a page that is rebuilt uses `Skeleton`, `Failed` and `useToast` instead, and this goes with its last user.
 */
export function Notes({
  problem,
  notice,
  loading,
  language,
}: Readonly<{
  problem: string | null;
  notice: string | null;
  loading: boolean;
  language: Language;
}>) {
  return (
    <>
      {loading ? <Skeleton label={translatorFor(language)("common.loading")} /> : null}
      {problem === null ? null : (
        <Notice tone="danger" role="alert">
          {problem}
        </Notice>
      )}
      {notice === null ? null : (
        <Notice tone="success" role="status">
          {notice}
        </Notice>
      )}
    </>
  );
}
