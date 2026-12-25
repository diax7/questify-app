"use client";

import type { Language, MessageKey } from "@questify/shared";
import type { ComponentType } from "react";
import styles from "#src/components/console/catalog.module.css";
import { CatalogAchievements } from "#src/components/console/CatalogAchievements.tsx";
import { CatalogAmounts } from "#src/components/console/CatalogAmounts.tsx";
import { CatalogFound } from "#src/components/console/CatalogFound.tsx";
import { CatalogItems } from "#src/components/console/CatalogItems.tsx";
import { CatalogLevels } from "#src/components/console/CatalogLevels.tsx";
import { CatalogTemplates } from "#src/components/console/CatalogTemplates.tsx";
import { useTab } from "#src/components/console/use-tab.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import type { Entry } from "#src/lib/catalog-find.ts";
import { CATALOG_LABEL, CATALOG_TABS, type CatalogTab } from "#src/lib/console-catalog.ts";
import { translatorFor } from "#src/lib/language.ts";
import { hasUnsaved } from "#src/lib/use-leave-guard.ts";
import { useAddress, useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { ListToolbar, SEARCH_FROM, useListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";

type Speaks = Readonly<{ language: Language }>;

type CatalogPart = Readonly<{
  Body: ComponentType<Speaks>;
  /** What a change here does to players and events, where that is not plain to see. */
  tip?: MessageKey;
  /** The page's button, where something new can be made. */
  create?: MessageKey;
}>;

const PARTS: Readonly<Record<CatalogTab, CatalogPart>> = {
  achievements: { Body: CatalogAchievements, tip: "console.catalog.achievements.info" },
  levels: { Body: CatalogLevels, tip: "console.catalog.xp.intro" },
  items: { Body: CatalogItems, create: "console.catalog.items.new" },
  templates: {
    Body: CatalogTemplates,
    tip: "console.catalog.templates.intro",
    create: "console.catalog.templates.new",
  },
  amounts: { Body: CatalogAmounts, tip: "console.catalog.amounts.intro" },
};

/** All that the address of this page can hold: the tab, what narrows it or is searched for, and an open drawer. */
const PLACE = ["tab", "show", "q", "edit", "new"] as const;

/** A tab in the address; the first one stands for a plain address (`useTab`). */
const on = (tab: CatalogTab) => (tab === CATALOG_TABS[0] ? {} : { tab });

/**
 * Where the catalog stands and the ways through it. The tabs and the search are one page, so its own guard says nothing
 * when what is typed in one tab would go: that is asked about here.
 */
function useCatalogPlace(language: Language) {
  const t = translatorFor(language);
  const [tab] = useTab(CATALOG_TABS);
  const list = useListFilter();
  const { editing, adding, close } = useDrawerAddress();
  const { href } = useAddress(PLACE);
  const { ask, dialog } = useConfirmation(language);
  const hrefOf = ({ tab: next, edit }: Entry) => href({ ...on(next), edit: edit ?? "" });
  const leaveFor = (next: CatalogTab, run: () => void) => {
    if (next === tab || !hasUnsaved()) {
      run();
      return;
    }
    ask({
      title: t("setup.unsaved.title"),
      body: t("common.unsavedBody"),
      confirmLabel: t("setup.unsaved.confirm"),
      tone: "danger",
      run,
    });
  };
  return {
    tab,
    list: {
      ...list,
      /** An address that names a drawer nobody can open is over with the first letter. */
      setQuery: (text: string) => {
        if (editing !== null) {
          close();
        }
        list.setQuery(text);
      },
    },
    /** An open drawer stands over its own tab, whatever is searched for. */
    searching: list.query.trim() !== "" && editing === null && !adding,
    dialog,
    turnTo: (next: CatalogTab) =>
      leaveFor(next, () => {
        list.clear();
        window.history.replaceState(null, "", href(on(next)));
      }),
    hrefOf,
    /**
     * What was found opens on its own tab, which is there when its drawer closes; Back leads to the words again. They stand
     * over the same tab then, so what is typed in it is still there.
     */
    open: (one: Entry) =>
      leaveFor(one.tab, () => {
        window.history.replaceState(null, "", href({ ...on(one.tab), q: list.query }));
        window.history.pushState(null, "", hrefOf(one));
        list.clear();
      }),
  };
}

/**
 * The catalog (T-709b to T-709d, FR-1403, FR-1746): what players of every event earn, and what organizers start an event
 * from. One tab for each part, kept in the address, and one search over all of them. Platform admins only; every change is
 * audited.
 */
export function CatalogPage({ language }: Speaks) {
  const t = translatorFor(language);
  const { tab, list, searching, dialog, turnTo, hrefOf, open } = useCatalogPlace(language);
  const { add } = useDrawerAddress();
  const { Body, tip, create } = PARTS[tab];
  return (
    <Stack>
      <PageHeader
        title={t("console.catalog.title")}
        info={tip === undefined || searching ? undefined : infoTip(t, tip)}
        search={
          <ListToolbar
            language={language}
            list={list}
            total={SEARCH_FROM}
            searchLabel={t("hq.catalog.search")}
          />
        }
        primary={
          create === undefined || searching ? undefined : (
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
          label: t(CATALOG_LABEL[key]),
          current: key === tab && !searching,
          select: () => turnTo(key),
        }))}
      />
      {searching ? (
        <CatalogFound
          language={language}
          query={list.query}
          clear={list.clear}
          hrefOf={hrefOf}
          open={open}
        />
      ) : null}
      <div className={styles.tab} hidden={searching}>
        <Body language={language} />
      </div>
      {dialog}
    </Stack>
  );
}
