"use client";

import type { ExportKind, Language, MessageKey } from "@questify/shared";
import { useEffect, useState } from "react";
import styles from "#src/components/analytics/analytics.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { saveExport } from "#src/lib/save-export.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { useAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon, type IconName } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { MenuPanel, useMenu } from "#src/ui/Menu.tsx";
import { nameInfo } from "#src/ui/name-info.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** The event's own files (FR-1206). A sponsor has one of its own, with totals and no player (FR-1626). */
const FILES: readonly Readonly<{ kind: ExportKind; label: MessageKey; icon: IconName }>[] = [
  { kind: "players", label: "analytics.export.players", icon: "users" },
  { kind: "completions", label: "analytics.export.completions", icon: "check" },
  { kind: "redemptions", label: "analytics.export.redemptions", icon: "gift" },
  { kind: "submissions", label: "analytics.export.submissions", icon: "edit" },
  { kind: "surveys", label: "analytics.export.surveys", icon: "list" },
];

/** `?export=1` leads straight to the files: the menu stands open, and a reload does not open it again. */
function useOpened(id: string): void {
  const { read, close } = useAddress(["export"]);
  const asked = read("export") !== null;
  useEffect(() => {
    if (asked) {
      document.getElementById(id)?.showPopover();
      close();
    }
    // `close` is a new function on every drawing; only the address starts this.
  }, [asked, id]);
}

/**
 * The spreadsheets of the event behind one button (FR-1206, FR-1306, FR-1626): five files, or with a sponsor chosen the
 * one with its totals, which the button then saves at once. The API writes every export into the audit log.
 */
export function ExportMenu({
  language,
  api,
  sponsorId,
}: Readonly<{ language: Language; api: string; sponsorId: string }>) {
  const t = useTranslator(language);
  const { menu, trigger } = useMenu();
  useOpened(menu.id);
  const { failed } = useToast();
  const [busy, setBusy] = useState(false);
  const title = t("analytics.export.title");
  const save = async (kind: ExportKind) => {
    setBusy(true);
    const result = await saveExport(api, kind, language, sponsorId);
    setBusy(false);
    if (typeof result === "object") {
      failed(
        result.refused === undefined
          ? t("analytics.export.failed")
          : describeProblem(result.refused, language, t).text,
      );
    }
  };
  const how = sponsorId === "" ? trigger : { onClick: () => void save("sponsor") };
  return (
    <div className={styles.export}>
      <Button variant="primary" {...how} disabled={busy} aria-busy={busy}>
        <Icon name="arrowDown" />
        {title}
      </Button>
      {nameInfo(infoTip(t, "analytics.export.hint"), title)}
      <MenuPanel
        menu={menu}
        name={title}
        title={title}
        sections={[
          {
            items: FILES.map(({ kind, label, icon }) => ({
              label: t(label),
              icon,
              select: () => void save(kind),
            })),
          },
        ]}
      />
    </div>
  );
}
