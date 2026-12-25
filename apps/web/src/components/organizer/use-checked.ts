"use client";

import { useState, type FocusEvent } from "react";

const TYPED = new Set(["radio", "checkbox", "button", "submit", "file"]);

/**
 * Whether the focus went on to another field of the form. A press on a button is not that: a line that appears under the
 * field at that moment would move the button away from under the pointer.
 */
export function movedOn({ relatedTarget: next }: Pick<FocusEvent, "relatedTarget">): boolean {
  return (
    next instanceof HTMLSelectElement ||
    next instanceof HTMLTextAreaElement ||
    (next instanceof HTMLInputElement && !TYPED.has(next.type))
  );
}

/**
 * When a form may say what is wrong with a field: once the person moved on from it, and for all of them once the form was
 * sent; never before. A field that was left empty is only missing when the form is sent: nobody passes through a form in
 * its order.
 */
export function useChecked<Name extends string>() {
  const [left, setLeft] = useState<readonly Name[]>([]);
  const [sent, setSent] = useState(false);
  return {
    says: (name: Name, empty = false): boolean => sent || (!empty && left.includes(name)),
    /** For a field's `onBlur`. */
    leave: (name: Name) => (blur: FocusEvent) => {
      if (movedOn(blur)) {
        setLeft((before) => (before.includes(name) ? before : [...before, name]));
      }
    },
    /** The form was sent. */
    send: () => setSent(true),
  };
}
