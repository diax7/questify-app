"use client";

import { eventApi, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { readActivation } from "#src/lib/activation.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";

const viewOf = (body: unknown) => readActivation(isRecord(body) ? body["activation"] : undefined);

/**
 * Where the event stands with Questify (FR-1019, FR-1020): when it was asked for, the note Questify sent back, and the
 * owner's two presses. Asking is one press, because it can be taken back; taking it back asks first.
 */
export function useActivation(info: EventInfo) {
  const { language, owner } = info;
  const t = useTranslator(language);
  const asks = !useReadOnly() && owner;
  const api = eventApi(info);
  const { state } = useEventRead(`${api}/activation`, viewOf, api);
  const { busy, change } = useChange(language, api);
  const { ask: confirm, dialog } = useConfirmation(language);
  const view = state.kind === "ready" ? state.value : null;
  return {
    /** When it was asked for, while it waits. */
    askedAt: view?.state === "requested" ? view.requestedAt : null,
    /** Why Questify did not open it. */
    note: view?.state === "rejected" ? view.note : null,
    busy,
    ask: () => void change({ method: "POST", path: "/activation" }, t("studio.asked")),
    /** Takes the request back; null for somebody who cannot. */
    withdraw: asks
      ? () =>
          confirm({
            title: t("studio.withdraw.title"),
            body: t("studio.withdraw.body"),
            confirmLabel: t("activation.withdraw"),
            tone: "danger",
            run: () => change({ method: "DELETE", path: "/activation" }, t("studio.withdrawn")),
          })
      : null,
    dialog,
  };
}

export type Standing = ReturnType<typeof useActivation>;
