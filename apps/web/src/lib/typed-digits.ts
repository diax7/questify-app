import { toWesternDigits } from "@questify/shared";

/**
 * What stands in a box of numbers while somebody types, in Western digits. The box is put right here and not by React:
 * a value set from outside throws the caret to the end, and "٥٢" typed after the 1 of 100 would become 15002.
 */
export function typedDigits(box: HTMLInputElement): string {
  const typed = toWesternDigits(box.value);
  if (typed !== box.value) {
    const caret = box.selectionStart;
    box.value = typed;
    box.setSelectionRange(caret, caret);
  }
  return typed;
}
