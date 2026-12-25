import { EXPEDITION as c, type MessageKey } from "@questify/shared";
import type { ComponentProps } from "react";
import type Ionicons from "@expo/vector-icons/Ionicons";
import type { Mark } from "#src/daily/daily-state.ts";

/** How a letter lies on the board: just typed, or turned over to what the server said about it. */
export type Look = "typed" | Mark;

type Face = Readonly<{
  ground: string;
  /** The lower edge, which makes it a piece of wood and not a square of colour. */
  edge: string;
  ink: string;
}>;

/** The faces of a letter. A key of the keyboard wears the same one, so both speak one language. */
export const FACES: Readonly<Record<Look, Face>> = {
  typed: { ground: c.ivory, edge: "#D6B984", ink: c.ink },
  2: { ground: "#1E6B56", edge: "#0B3429", ink: c.cream },
  1: { ground: c.gold, edge: "#A8742C", ink: c.ink },
  0: { ground: "#6B5641", edge: "#3E2E1F", ink: "#F0E2CB" },
};

/** What each mark is without its colour: a sign on the letter, and words (WCAG 1.4.1). */
export const SIGNS: Readonly<
  Record<Mark, Readonly<{ sign: ComponentProps<typeof Ionicons>["name"]; label: MessageKey }>>
> = {
  2: { sign: "checkmark-sharp", label: "daily.word.markRight" },
  1: { sign: "ellipse-outline", label: "daily.word.markElsewhere" },
  0: { sign: "close-sharp", label: "daily.word.markAbsent" },
};
