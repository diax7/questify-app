"use client";

import type { Language, MessageKey } from "@questify/shared";
import type { ComponentType } from "react";
import { CatalogAchievements } from "#src/components/console/CatalogAchievements.tsx";
import { CatalogAmounts } from "#src/components/console/CatalogAmounts.tsx";
import { CatalogItems } from "#src/components/console/CatalogItems.tsx";
import { CatalogLevels } from "#src/components/console/CatalogLevels.tsx";
import { CatalogTemplates } from "#src/components/console/CatalogTemplates.tsx";
import { useTab } from "#src/components/console/use-tab.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { CATALOG_TABS, type CatalogTab } from "#src/lib/console-catalog.ts";
import { translatorFor } from "#src/lib/language.ts";
import { hasUnsaved } from "#src/lib/use-leave-guard.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";

type Speaks = Readonly<{ language: Language }>;

type CatalogPart = Readonly<{
  label: MessageKey;
  Body: ComponentType<Speaks>;
  /** What a change here does to players and events, where that is not plain to see. */
  tip?: MessageKey;
  /** The page's button, where something new can be made. */
  create?: MessageKey;
}>;

const PARTS: Readonly<Record<CatalogTab, CatalogPart>> = {
  achievements: {
    label: "console.catalog.tab.achievements",
    Body: CatalogAchievements,
    tip: "console.catalog.achievements.info",
  },
  levels: { label: "hq.catalog.levels", Body: CatalogLevels, tip: "console.catalog.xp.intro" },
  items: {
    label: "console.catalog.tab.items",
    Body: CatalogItems,
    create: "console.catalog.items.new",
  },
  templates: {
    label: "console.catalog.tab.templates",
    Body: CatalogTemplates,
    tip: "console.catalog.templates.intro",
    create: "console.catalog.templates.new",
  },
  amounts: {
    label: "console.catalog.tab.amounts",
    Body: CatalogAmounts,
    tip: "console.catalog.amounts.intro",
  },
};

/**
 * The catalog (T-709b to T-709d, FR-1403, FR-1746): what players of every event earn, and what organizers start an event
 * from. One tab for each part, kept in the address. Platform admins only; every change is audited.
 */
export function CatalogPage({ language }: Speaks) {
  const t = translatorFor(language);
  const [tab, show] = useTab(CATALOG_TABS);
  const { add } = useDrawerAddress();
  const { ask, dialog } = useConfirmation(language);
  /** The page stays, so its own guard says nothing: what is typed in this tab is asked about here. */
  const turnTo = (next: CatalogTab) => {
    if (next === tab || !hasUnsaved()) {
      show(next);
      return;
    }
    ask({
      title: t("setup.unsaved.title"),
      body: t("common.unsavedBody"),
      confirmLabel: t("setup.unsaved.confirm"),
      tone: "danger",
      run: () => show(next),
    });
  };
  const { Body, tip, create } = PARTS[tab];
  return (
    <Stack>
      <PageHeader
        title={t("console.catalog.title")}
        info={tip === undefined ? undefined : infoTip(t, tip)}
        primary={
          create === undefined ? undefined : (
            <Button variant="primary" onClick={add}>
              <Icon name="plus" />
              {t(create)}
            </Button>
          )
        }
      />
      <Tabs
        label={t("console.catalog.tabs")}
        items={CATALOG_TABS.map((key) => ({
          key,
          label: t(PARTS[key].label),
          current: key === tab,
          select: () => turnTo(key),
        }))}
      />
      <Body language={language} />
      {dialog}
    </Stack>
  );
}
