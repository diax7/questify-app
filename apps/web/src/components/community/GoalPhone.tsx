"use client";

import { useEffect, useMemo } from "react";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { PhoneFrame } from "#src/components/phone/PhoneFrame.tsx";
import { usePhone } from "#src/components/phone/usePhone.ts";
import { usePhoneSource } from "#src/components/phone/usePhoneSource.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import type { GoalDraft } from "#src/lib/goal-form.ts";
import { withGoal } from "#src/lib/goal-preview.ts";

/** The player's Home on the live phone, with the goal as it is being typed. The event is read when the phone is first shown. */
export function GoalPhone({
  goalId,
  draft,
  ...place
}: Place & Readonly<{ goalId: string; draft: GoalDraft }>) {
  const { read, retry } = usePhoneSource(eventApi(place));
  const event = read.kind === "ready" ? read.source.team : undefined;
  const team = useMemo(
    () => (event === undefined ? undefined : withGoal(event, goalId, draft)),
    [event, goalId, draft],
  );
  const phone = usePhone({ ...place, team });
  const { open } = phone;
  useEffect(() => open({ screen: "home" }), [open]);
  return (
    <PhoneFrame
      language={place.language}
      phone={phone}
      broken={read.kind === "failed" ? { retry } : undefined}
    />
  );
}
