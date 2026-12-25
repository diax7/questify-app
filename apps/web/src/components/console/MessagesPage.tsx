"use client";

import type { Language } from "@questify/shared";
import { ContactDetails } from "#src/components/console/ContactDetails.tsx";
import { Pushes, SAVED_TEXT } from "#src/components/console/Pushes.tsx";
import { useTab } from "#src/components/console/use-tab.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";

/**
 * How Questify reaches players and they reach Questify (T-706, T-706b, FR-1777, FR-1780, FR-1731): the pushes to a group
 * with the text they start from, and the contact details. The other saved texts wait until something sends them (C-09).
 */
export function MessagesPage({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const [tab, show] = useTab(["push", "contact"]);
  const drawer = useDrawerAddress();
  const title = t("console.messages.title");
  return (
    <Stack>
      {tab === "push" ? (
        <PageHeader
          title={title}
          primary={
            <Button variant="primary" onClick={drawer.add}>
              {t("hq.push.new")}
            </Button>
          }
          menu={
            <RowMenu
              language={language}
              title={title}
              items={[
                {
                  label: t("hq.push.saved"),
                  icon: "edit",
                  select: () => drawer.edit(SAVED_TEXT),
                },
              ]}
            />
          }
        />
      ) : (
        <PageHeader title={title} />
      )}
      <Tabs
        label={title}
        items={(["push", "contact"] as const).map((key) => ({
          key,
          label: t(`hq.push.${key === "push" ? "tab" : "contact"}`),
          current: tab === key,
          select: () => show(key),
        }))}
      />
      {tab === "push" ? (
        <Pushes language={language} drawer={drawer} />
      ) : (
        <ContactDetails language={language} drawer={drawer} />
      )}
    </Stack>
  );
}
