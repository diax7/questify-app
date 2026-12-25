"use client";

import type { Language } from "@questify/shared";
import type { FocusEvent, ReactNode } from "react";
import type { Needed } from "#src/components/organizer/Awaited.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import type { SendStep } from "#src/components/organizer/use-steps.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { DeskTyped } from "#src/lib/prize-form.ts";
import { readShelf } from "#src/lib/reward-shelf.ts";
import { DESK_PLACE_LIMIT, deskIsSet } from "#src/lib/rewards.ts";

/** Whether the prize desk has a place already, and the read that says so. */
export type Desk = Readonly<{ needs: Needed; set: boolean }>;

/** For a form that makes something the desk hands over: the first one asks where that desk stands (FR-1716). */
export function WithDesk({
  api,
  children,
}: Readonly<{ api: string; children: (desk: Desk) => ReactNode }>) {
  const shelf = useEventRead(`${api}/rewards`, readShelf, api);
  const { state } = shelf;
  return children({
    needs: shelf,
    set: state.kind !== "ready" || deskIsSet(state.value.shop.desk),
  });
}

/** Saves the desk's place first when the form asked for it: the server refuses what is handed over without one. */
export async function sendDeskPlace(
  send: SendStep,
  asked: boolean,
  { deskAr, deskEn }: DeskTyped,
): Promise<boolean> {
  const payload = { desk: { location: { ar: deskAr, en: deskEn } } };
  return !asked || (await send({ method: "PUT", path: "/shop", payload })) !== null;
}

/** Where the prize desk stands, in both languages, when the form has to ask for it. */
export function DeskPlace({
  language,
  asked,
  typed: { deskAr, deskEn },
  error,
  busy,
  leave,
  set,
}: Readonly<{
  language: Language;
  asked: boolean;
  typed: DeskTyped;
  error: string | undefined;
  busy: boolean;
  leave: (blur: FocusEvent) => void;
  set: (change: Partial<DeskTyped>) => void;
}>) {
  const t = useTranslator(language);
  return !asked ? null : (
    <TwoLanguages
      language={language}
      labels={{ ar: t("rewards.desk.locationAr"), en: t("rewards.desk.locationEn") }}
      texts={{ ar: deskAr, en: deskEn }}
      error={error}
      limit={DESK_PLACE_LIMIT}
      disabled={busy}
      leave={leave}
      change={(lang, text) => set(lang === "ar" ? { deskAr: text } : { deskEn: text })}
    />
  );
}
