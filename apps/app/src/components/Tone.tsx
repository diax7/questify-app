import { createContext, useContext, type ReactNode } from "react";

/** What lies under the words: the paper of a page, or the night of a camera and of a moment that shines. */
export type Tone = "paper" | "night";

const ToneContext = createContext<Tone>("paper");

/** The surface a part stands on. `AppText` asks for it, so words are readable on both without a colour of their own. */
export const useTone = (): Tone => useContext(ToneContext);

/** Every surface says what it is: a dark page, and a light card that lies on one. */
export function OnTone({ tone, children }: Readonly<{ tone: Tone; children?: ReactNode }>) {
  return <ToneContext.Provider value={tone}>{children}</ToneContext.Provider>;
}
