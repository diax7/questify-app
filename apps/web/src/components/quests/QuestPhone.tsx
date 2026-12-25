"use client";

import type { PreviewTeam } from "@questify/shared";
import { useEffect, useMemo } from "react";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { PhoneFrame } from "#src/components/phone/PhoneFrame.tsx";
import { usePhone } from "#src/components/phone/usePhone.ts";
import { usePhoneSource } from "#src/components/phone/usePhoneSource.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { withQuest } from "#src/lib/quest-preview.ts";
import type { QuestDraft } from "#src/lib/quests.ts";

/**
 * The player's own page of a quest on the live phone, as it is being typed. The event is read when the phone is first
 * shown.
 */
export function QuestPhone({
  questId,
  draft,
  ...place
}: Place & Readonly<{ questId: string; draft: QuestDraft }>) {
  const { read, retry } = usePhoneSource(eventApi(place));
  const event: PreviewTeam | undefined = read.kind === "ready" ? read.source.team : undefined;
  const team = useMemo(
    () => (event === undefined ? undefined : withQuest(event, questId, draft)),
    [event, questId, draft],
  );
  const phone = usePhone({ ...place, team });
  const { open } = phone;
  useEffect(() => open({ screen: "quests", questId }), [open, questId]);
  return (
    <PhoneFrame
      language={place.language}
      phone={phone}
      broken={read.kind === "failed" ? { retry } : undefined}
    />
  );
}
