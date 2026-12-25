import { toWesternDigits } from "@questify/shared";

export const CODE_LENGTH = 6;

const digitsIn = (typed: string): string => toWesternDigits(typed).replace(/\D/gu, "");

/**
 * The digits of a code, however it came: typed on an Arabic keypad, pasted with a space in it, or from the phone's own
 * suggestion.
 */
export const codeDigits = (typed: string): string => digitsIn(typed).slice(0, CODE_LENGTH);

/** The piece that was put into `short` at one place and made it `long`; undefined when something else happened. */
function putInto(short: string, long: string): string | undefined {
  const size = long.length - short.length;
  for (let at = short.length; at >= 0; at -= 1)
    if (long.slice(0, at) + long.slice(at + size) === short) return long.slice(at, at + size);
  return undefined;
}

/**
 * What stands in the boxes when a person types on after `refused`, a code that was not right. All of it counts as
 * selected: the next digit, or a pasted code, takes its place wherever the phone had put its own mark, and deleting one
 * digit deletes them all.
 */
export function typedOver(refused: string, typed: string): string {
  const digits = digitsIn(typed);
  if (digits.length > refused.length)
    return (putInto(refused, digits) ?? digits).slice(0, CODE_LENGTH);
  const oneLess = digits.length === refused.length - 1 && putInto(digits, refused) !== undefined;
  return oneLess ? "" : digits;
}

/**
 * A complete code goes out by itself, once. After a try that did not get through the person says when, because the
 * server counts every try.
 */
export const goesByItself = (digits: string, tried: boolean): boolean =>
  digits.length === CODE_LENGTH && !tried;

const two = (n: number): string => String(n).padStart(2, "0");

/** The time left, as a clock shows it: 0:28, 12:05, 1:02:10. */
export function clockText(seconds: number): string {
  const [hours, minutes, rest] = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
  return hours > 0 ? `${hours}:${two(minutes)}:${two(rest)}` : `${minutes}:${two(rest)}`;
}

/** An address that can get a mail at all. The server has the last word; this only keeps half a one from being sent. */
export const looksLikeEmail = (typed: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(typed.trim());
