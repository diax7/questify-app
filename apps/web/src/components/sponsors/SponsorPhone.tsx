"use client";

import { useEffect, useMemo } from "react";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { PhoneFrame } from "#src/components/phone/PhoneFrame.tsx";
import { usePhone } from "#src/components/phone/usePhone.ts";
import { usePhoneSource } from "#src/components/phone/usePhoneSource.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { translatorFor } from "#src/lib/language.ts";
import type { SponsorTyped } from "#src/lib/sponsor-form.ts";
import { withSponsor } from "#src/lib/sponsor-preview.ts";

const nameless = () => ({
  ar: translatorFor("ar")("analytics.sponsor.label"),
  en: translatorFor("en")("analytics.sponsor.label"),
});

/** The sponsor's own page on the live phone, as it is being typed. The event is read when the phone is first shown. */
export function SponsorPhone({
  sponsorId,
  typed,
  ...place
}: Place & Readonly<{ sponsorId: string; typed: SponsorTyped }>) {
  const { read, retry } = usePhoneSource(eventApi(place));
  const event = read.kind === "ready" ? read.source.team : undefined;
  const team = useMemo(
    () => (event === undefined ? undefined : withSponsor(event, sponsorId, typed, nameless())),
    [event, sponsorId, typed],
  );
  const phone = usePhone({ ...place, team });
  const { open } = phone;
  useEffect(() => open({ screen: "sponsor", sponsorId }), [open, sponsorId]);
  return (
    <PhoneFrame
      language={place.language}
      phone={phone}
      broken={read.kind === "failed" ? { retry } : undefined}
    />
  );
}
