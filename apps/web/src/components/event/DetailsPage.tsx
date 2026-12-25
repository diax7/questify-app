"use client";

import type { Language } from "@questify/shared";
import { DetailsForm } from "#src/components/event/DetailsForm.tsx";
import { useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { explainItem } from "#src/components/organizer/explain-item.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";

/** The event's details on a page of their own (OD-26), with the way to the guided setup's step about them (FR-1756). */
export function DetailsPage({ language }: Readonly<{ language: Language }>) {
  const t = useTranslator(language);
  const info = useEventInfo();
  return (
    <Stack>
      <PageHeader
        title={t("studio.menu.details")}
        menu={
          info === null ? undefined : (
            <RowMenu language={language} items={[explainItem(info, "details", t)]} />
          )
        }
      />
      <DetailsForm />
    </Stack>
  );
}
