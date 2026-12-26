"use client";

import { MESSAGES } from "@questify/shared";
import type { ReactNode } from "react";
import { keepAllTexts } from "#src/lib/texts.ts";

keepAllTexts(MESSAGES);

/**
 * Around the pages of a team (organizers, console, account): they name thousands of texts, some in both languages, so the
 * browser fetches the whole table once, as a script of its own that it keeps. A public page never imports this.
 */
export function AllTexts({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
