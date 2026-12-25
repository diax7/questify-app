"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { keepTexts, type Texts } from "#src/lib/texts.ts";

/** Hands the browser the texts its page brought along, before anything inside asks for one (`lib/public-texts.ts`). */
export function PublicTexts({
  language,
  texts,
  children,
}: Readonly<{ language: Language; texts: Texts; children: ReactNode }>) {
  keepTexts(language, texts);
  return children;
}
