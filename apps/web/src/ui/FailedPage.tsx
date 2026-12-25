"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { useReadAgain } from "#src/lib/use-read-again.ts";
import { Failed } from "#src/ui/Failed.tsx";

/**
 * The whole page, when the server that draws it could not read what it needs, such as who is signed in. The server is
 * asked again on a press, and by itself while the page is looked at.
 */
export function FailedPage({
  language,
  second,
}: Readonly<{ language: Language; second?: ReactNode }>) {
  const { busy, again } = useReadAgain(true);
  return <Failed size="page" language={language} retry={again} busy={busy} second={second} />;
}
