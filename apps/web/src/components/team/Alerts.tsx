"use client";

import type { Language, OrganizerAlertSwitches, OrganizerAlertType } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { OnOff } from "#src/components/event/FeatureRows.tsx";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  ALERT_ICONS,
  ALERT_LABELS,
  ALERT_ORDER,
  readAlertSwitches,
  withAlertSwitch,
} from "#src/lib/organizer-alerts.ts";
import { List, ListRow } from "#src/ui/ListRow.tsx";

const PATH = "/alerts/me";

/**
 * The switches as they stand on the page. All of them are sent with every change, so each change starts from what was
 * put last, "Undo" of an older message included, and the next one waits until this one is saved.
 */
function useSwitches(language: Language, api: string, stored: OrganizerAlertSwitches) {
  const { busy, change } = useChange(language, api);
  const [asked, setAsked] = useState<OrganizerAlertSwitches | null>(null);
  useEffect(() => setAsked(null), [stored]);
  const now = asked ?? stored;
  const latest = useRef(now);
  useEffect(() => {
    latest.current = now;
  });
  const flip = async (type: OrganizerAlertType, on: boolean): Promise<void> => {
    const payload = withAlertSwitch(latest.current, type, on);
    setAsked(payload);
    const undo = () => void flip(type, !on);
    if ((await change({ method: "PUT", path: PATH, payload }, undefined, undo)) === null) {
      setAsked(null);
    }
  };
  return { now, busy, flip };
}

function AlertRows({
  language,
  api,
  stored,
}: Readonly<{ language: Language; api: string; stored: OrganizerAlertSwitches }>) {
  const t = useTranslator(language);
  const { now, busy, flip } = useSwitches(language, api, stored);
  return (
    <List label={t("alerts.title")}>
      {ALERT_ORDER.map((type) => (
        <ListRow
          key={type}
          tight
          language={language}
          icon={ALERT_ICONS[type]}
          title={t(ALERT_LABELS[type])}
          action={
            <OnOff
              owner
              language={language}
              label={t(ALERT_LABELS[type])}
              on={now[type]}
              busy={busy}
              flip={(on) => void flip(type, on)}
            />
          }
        />
      ))}
    </List>
  );
}

/** What the reader wants to hear about by email (FR-1727). Everybody on the team has switches of their own. */
export function Alerts({ language, api }: Readonly<{ language: Language; api: string }>) {
  const read = useEventRead(`${api}${PATH}`, readAlertSwitches, api);
  const { state } = read;
  return (
    <Awaited language={language} read={read}>
      {state.kind === "ready" ? (
        <AlertRows language={language} api={api} stored={state.value} />
      ) : null}
    </Awaited>
  );
}
