"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { isRecord } from "#src/lib/is-record.ts";
import type { DeviceLine } from "#src/lib/devices.ts";

const MANY = {
  screens: {
    title: "devices.revokeScreens",
    body: "devices.revokeScreensConfirm",
    payload: { kind: "screen" },
  },
  all: { title: "devices.revokeAll", body: "devices.revokeAllConfirm", payload: {} },
} as const;

/**
 * Takes devices off the event: one, every big screen (ADR-241: a screen's link is never shown again, so this is how a lost
 * one ends), or all of them. It always asks first, because their screens go blank at once; `done` hears what to say.
 */
export function useUnpair({
  language,
  api,
  done,
}: Readonly<{ language: Language; api: string; done: (says: string) => void }>) {
  const t = useTranslator(language);
  const { busy, send } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const one = ({ id, label }: DeviceLine) =>
    ask({
      title: t("devices.revoke"),
      body: t("devices.revokeConfirm", { label }),
      confirmLabel: t("devices.revoke"),
      tone: "danger",
      run: async () => {
        const answer = await send({ method: "POST", path: `/devices/${id}/revoke`, payload: {} });
        if (answer !== null) {
          done(t("devices.status.revoked"));
        }
      },
    });
  const many = (which: keyof typeof MANY) =>
    ask({
      title: t(MANY[which].title),
      body: t(MANY[which].body),
      confirmLabel: t("devices.revoke"),
      tone: "danger",
      run: async () => {
        const { payload } = MANY[which];
        const answer = await send({ method: "POST", path: "/devices/revoke", payload });
        if (answer !== null) {
          const count = isRecord(answer.body) ? Number(answer.body["revoked"] ?? 0) : 0;
          done(t("devices.revoked", { count: formatNumber(count, language) }));
        }
      },
    });
  return { one, many, busy, dialog };
}
