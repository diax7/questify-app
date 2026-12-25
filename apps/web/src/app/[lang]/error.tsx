"use client";

import { useParams } from "next/navigation";
import { isLanguage } from "#src/lib/language.ts";
import { CrashedPage, type CrashProps } from "#src/ui/CrashedPage.tsx";
import { AppShell } from "#src/ui/Shell.tsx";

/** A page that crashed outside any shell, or together with it (CP15). */
export default function PageError(crash: CrashProps) {
  const { lang } = useParams<{ lang?: string }>();
  return (
    <AppShell area="public" language={isLanguage(lang) ? lang : "en"}>
      <CrashedPage {...crash} />
    </AppShell>
  );
}
