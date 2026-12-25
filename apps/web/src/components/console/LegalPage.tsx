"use client";

import type { Language } from "@questify/shared";
import { HelpTexts } from "#src/components/console/HelpTexts.tsx";
import { LegalTexts } from "#src/components/console/LegalTexts.tsx";
import { useTab } from "#src/components/console/use-tab.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";

/** The legal documents people accept and the help articles they read (T-707, FR-1781, FR-1782). */
export function LegalPage({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const [tab, show] = useTab(["documents", "faq"]);
  const drawer = useDrawerAddress();
  const title = t("console.legal.title");
  return (
    <Stack>
      <PageHeader
        title={title}
        primary={
          tab === "faq" ? (
            <Button variant="primary" onClick={drawer.add}>
              {t("console.help.new")}
            </Button>
          ) : undefined
        }
      />
      <Tabs
        label={title}
        items={(["documents", "faq"] as const).map((key) => ({
          key,
          label: t(`console.legal.tab.${key}`),
          current: tab === key,
          select: () => show(key),
        }))}
      />
      {tab === "documents" ? (
        <LegalTexts language={language} />
      ) : (
        <HelpTexts language={language} drawer={drawer} />
      )}
    </Stack>
  );
}
