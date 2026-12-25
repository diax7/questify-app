"use client";

import { useEffect, useMemo } from "react";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { PhoneFrame } from "#src/components/phone/PhoneFrame.tsx";
import { usePhone } from "#src/components/phone/usePhone.ts";
import { usePhoneSource } from "#src/components/phone/usePhoneSource.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { translatorFor } from "#src/lib/language.ts";
import type { SessionTyped } from "#src/lib/session-form.ts";
import { withSession, type Around, type KindNames } from "#src/lib/session-preview.ts";

const inBoth = (key: Parameters<ReturnType<typeof translatorFor>>[0]) => ({
  ar: translatorFor("ar")(key),
  en: translatorFor("en")(key),
});

const kinds = (): KindNames => ({
  talk: inBoth("sessions.page.kind.talk"),
  workshop: inBoth("sessions.page.kind.workshop"),
  activity: inBoth("sessions.page.kind.activity"),
});

/** The agenda on the live phone, with the session as it is being typed among the others of its day. */
export function SessionPhone({
  id,
  typed,
  sessions,
  clock,
  ...place
}: Place & Omit<Around, "kinds"> & Readonly<{ typed: SessionTyped }>) {
  const { read, retry } = usePhoneSource(eventApi(place));
  const event = read.kind === "ready" ? read.source.team : undefined;
  const team = useMemo(
    () =>
      event === undefined
        ? undefined
        : withSession(event, typed, { id, sessions, clock, kinds: kinds() }),
    [event, typed, id, sessions, clock],
  );
  const phone = usePhone({ ...place, team });
  const { open } = phone;
  useEffect(() => open({ screen: "agenda" }), [open]);
  return (
    <PhoneFrame
      language={place.language}
      phone={phone}
      broken={read.kind === "failed" ? { retry } : undefined}
    />
  );
}
