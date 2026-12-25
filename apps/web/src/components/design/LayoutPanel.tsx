"use client";

import { applyPreset, presetLayout } from "@questify/shared";
import { useState } from "react";
import { BarOrder } from "#src/components/design/BarOrder.tsx";
import {
  useDesign,
  useDesignFrame,
  useDesignWhenRead,
} from "#src/components/design/DesignDraft.tsx";
import { HomeOrder } from "#src/components/design/HomeOrder.tsx";
import { InfoOrder } from "#src/components/design/InfoOrder.tsx";
import type { Opened } from "#src/components/design/OrderList.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { inLayout, type DesignFault } from "#src/lib/design-draft.ts";
import { RowMenu } from "#src/ui/RowMenu.tsx";

/** The block, card or section whose words a fault is about. */
const whereOf = (fault: DesignFault | null | undefined): string | null =>
  fault?.part === "layout" ? fault.fault.where : null;

/** Whose words are open: one at a time on the page. What a press on Save found wrong opens by itself. */
function useOpened(): Opened {
  const { fault, found } = useDesign();
  const [open, edit] = useState(whereOf(fault));
  const [seen, setSeen] = useState(found);
  if (found !== seen) {
    setSeen(found);
    const where = whereOf(found?.fault);
    if (where !== null) edit(where);
  }
  return { open, edit };
}

/** What stands where in the app: Home, the bar under it, and the page with the event's facts. */
export function LayoutPanel() {
  const opened = useOpened();
  return (
    <>
      <HomeOrder {...opened} />
      <BarOrder />
      <InfoOrder {...opened} />
    </>
  );
}

/** The way back to Questify's own order, after a question. What the organizer wrote stays (FR-1831). */
export function LayoutMenu() {
  const { language } = useDesignFrame();
  const design = useDesignWhenRead();
  const t = useTranslator(language);
  const { ask, dialog } = useConfirmation(language);
  const own = presetLayout("classic");
  if (design === null || design.closed || own === undefined) {
    return null;
  }
  const reset = () =>
    ask({
      title: t("design.resetTitle"),
      body: t("design.resetBody"),
      confirmLabel: t("design.reset"),
      run: () =>
        design.change(
          inLayout((layout) => applyPreset(layout, own)),
          { screen: "home" },
        ),
    });
  return (
    <>
      <RowMenu
        language={language}
        title={t("design.layout")}
        items={[{ label: t("design.reset"), icon: "undo", select: reset }]}
      />
      {dialog}
    </>
  );
}
