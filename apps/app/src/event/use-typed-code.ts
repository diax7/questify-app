import { useEffect, useRef, useState } from "react";
import type { TextInput } from "react-native";
import type { Refused } from "#src/event/outcome-text.ts";

/** The longest code a quest can have. */
export const LONGEST = 32;

/** Letters and digits only as typed (Arabic-Indic digits pass and the server makes them Western). */
const typedCode = (text: string): string =>
  text.replace(/[^A-Za-z0-9٠-٩۰-۹]/gu, "").slice(0, LONGEST);

/** Whether a letter in it is not one a code can have. A space or a dash is left out without a word. */
const hasOtherLetters = (text: string): boolean => /\p{L}/u.test(text.replace(/[A-Za-z]/gu, ""));

/** What stands in the box, and whether a letter was just typed that it cannot take. `onNew` runs when the code changes. */
export function useTyped(onNew: () => void) {
  const [code, setCode] = useState("");
  const [other, setOther] = useState(false);
  const edit = (text: string) => {
    const next = typedCode(text);
    // The letter that is not taken leaves the box as it was, so only a change can take the word back.
    if (hasOtherLetters(text)) setOther(true);
    else if (next !== code) setOther(false);
    if (next !== code) onNew();
    setCode(next);
  };
  return { code, other, edit };
}

/** After a wrong code the box has the focus again, and what stands in it is marked, to be written over. */
export function useBackInBox(refused: Refused | null, busy: boolean) {
  const box = useRef<TextInput>(null);
  const wrong = refused?.kind === "wrong_code" && !busy ? refused : null;
  useEffect(() => {
    if (wrong !== null) box.current?.focus();
  }, [wrong]);
  return box;
}
