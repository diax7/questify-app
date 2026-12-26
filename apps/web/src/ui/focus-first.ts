"use client";

/** How many frames the errors get to appear: they are drawn right after the state that holds them changes. */
const FRAMES = 20;

/** Whether somebody went on to another box of the form since `from` had the focus: what they type belongs there. */
function movedOn(inside: ParentNode, from: Element | null): boolean {
  const now = document.activeElement;
  return (
    now !== null && now !== from && inside.contains(now) && now.matches("input, textarea, select")
  );
}

/** Puts the focus in a field and the field in sight, out of any folded part: nobody sees a mark in there. */
function show(field: HTMLElement): void {
  for (let fold = field.closest("details"); fold !== null;) {
    fold.open = true;
    fold = fold.parentElement?.closest("details") ?? null;
  }
  field.focus({ preventScroll: true });
  field.scrollIntoView({ block: "center" });
}

/**
 * After a Save that was refused: brings the first field that is wrong into sight and puts the focus in it, so what to do
 * next is on the screen whatever the form's length. Give each field its text through `Field error`, which writes it under
 * the field and marks it (`aria-invalid`, `aria-describedby`), then call this. `inside` limits it to one form. `nowhere`
 * is called when no field of it is marked after all: what is wrong has no place on the form just now, and has to be said
 * another way. Whoever is in another box by the time the errors are drawn stays in it.
 */
export function focusFirst(inside: ParentNode = document, nowhere?: () => void): void {
  let left = FRAMES;
  const from = document.activeElement;
  const look = () => {
    const field = inside.querySelector<HTMLElement>('[aria-invalid="true"]:not([disabled])');
    if (field === null) {
      left -= 1;
      if (left > 0) {
        requestAnimationFrame(look);
      } else if (inside.isConnected) {
        nowhere?.();
      }
      return;
    }
    if (!movedOn(inside, from)) {
      show(field);
    }
  };
  requestAnimationFrame(look);
}
