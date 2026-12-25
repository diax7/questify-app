"use client";

import type { Language } from "@questify/shared";
import { useState, type ComponentProps, type KeyboardEvent, type MouseEvent } from "react";
import { translatorFor } from "#src/lib/language.ts";
import { localWords } from "#src/lib/local-words.ts";
import { Input } from "#src/ui/Field.tsx";
import styles from "#src/ui/form.module.css";
import { Icon } from "#src/ui/Icon.tsx";

/** Keys that change a part of the date, or move from part to part. */
const writes = ({ key, ctrlKey, metaKey }: KeyboardEvent): boolean =>
  !ctrlKey && !metaKey && (key.length === 1 || /^(Arrow|Backspace|Delete)/.test(key));

/** The browser's own calendar and clock, wherever in the field the press lands. */
function openPicker(field: HTMLInputElement): void {
  try {
    field.showPicker();
  } catch {
    // An older browser, or one that opens it by itself: the field works as the browser made it.
  }
}

type Props = Omit<ComponentProps<"input">, "type" | "value" | "dir" | "onClick" | "onKeyUp"> &
  Readonly<{
    language: Language;
    /** What a date field holds: `2026-12-25T23:30`, or `2026-12-25` with `day`. */
    value: string;
    /** A day without a time. */
    day?: boolean;
    /** What an empty field says when "Choose" is wrong: that nothing ends it, for example. */
    empty?: string;
  }>;

/** What lies over the browser's field: our words and a calendar, or what an empty field says. */
function Face({
  language,
  value,
  empty,
}: Readonly<{ language: Language; value: string; empty: string }>) {
  const words = localWords(value, language);
  return (
    <span
      className={styles.momentWords}
      data-face=""
      data-empty={words === undefined ? "" : undefined}
      aria-hidden="true"
    >
      <span className={styles.momentText}>
        {words === undefined ? null : <span>{words.weekday}</span>}
        <span>{words?.date ?? empty}</span>
      </span>
      <Icon name="calendar" />
    </span>
  );
}

/**
 * A day and a time inside a `Field`, in our words: "Fri, 25 Dec 2026 · 23:30". It is the browser's own field with its own
 * picker; our words lie over it, because a browser writes a date by its own settings and not in the page's language.
 * Someone who comes with the keyboard, or starts to type, sees the browser's parts until they leave. A field too narrow
 * for all of it leaves out the calendar, then the weekday. The zone belongs in the title of the group, once.
 */
export function DateTimeInput({
  language,
  value,
  day = false,
  empty = translatorFor(language)("liveOps.choose"),
  onKeyDown,
  onBlur,
  ...props
}: Props) {
  const [typing, setTyping] = useState(false);
  const pressed = (press: MouseEvent<HTMLInputElement>) => {
    // A press on the label only leads into the field (`detail` is 0), and one on a part that is being typed stays there.
    if (press.detail > 0 && !typing) {
      openPicker(press.currentTarget);
    }
  };
  return (
    <div className={styles.moment} data-typing={typing ? "" : undefined}>
      <Input
        {...props}
        type={day ? "date" : "datetime-local"}
        dir="ltr"
        value={value}
        onClick={pressed}
        onKeyDown={(key) => {
          if (writes(key)) {
            setTyping(true);
          }
          onKeyDown?.(key);
        }}
        onKeyUp={(key) => {
          if (key.key === "Tab") {
            setTyping(true);
          }
        }}
        onBlur={(left) => {
          setTyping(false);
          onBlur?.(left);
        }}
      />
      <Face language={language} value={value} empty={empty} />
    </div>
  );
}
