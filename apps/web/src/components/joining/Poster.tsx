"use client";

import { EXPEDITION } from "@questify/shared";
import { createPortal } from "react-dom";
import { EventCover } from "#src/components/event/EventCover.tsx";
import styles from "#src/components/joining/joining.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { WEB_ART } from "#src/lib/art-names.ts";
import type { EventView } from "#src/lib/events.ts";
import type { Invite } from "#src/lib/join-invite.ts";
import { directionOf } from "#src/lib/language.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { QrImage } from "#src/ui/QrImage.tsx";

/** A name longer than this is set smaller, so it stays in two lines. */
const LONG = 34;

/** The invitation on one sheet of A4, for the door or the stand. Only the printer sees it. */
export function Poster({
  organizerId,
  event,
  invitation: { spoken, name, about, link, code, byQr },
}: Readonly<{ organizerId: string; event: EventView; invitation: Invite }>) {
  const t = useTranslator(spoken);
  return createPortal(
    <article className={styles.poster} lang={spoken} dir={directionOf(spoken)}>
      <div className={styles.posterCover}>
        <EventCover
          organizerId={organizerId}
          eventId={event.id}
          name={event.name}
          banner={event.branding?.banner}
        />
      </div>
      <p className={styles.posterName} data-long={name.length > LONG ? "" : undefined}>
        {name}
      </p>
      <p className={styles.posterAbout}>{about}</p>
      <div className={styles.posterJoin}>
        <strong>{t("venue.join")}</strong>
        {byQr ? <QrImage text={link} label={t("events.join.qr")} size="large" /> : null}
        {code === null ? null : <span dir="ltr">{code}</span>}
      </div>
      <p className={styles.posterFoot} dir="ltr">
        <ArtImage src={WEB_ART.mark} width={28} height={28} />
        {EXPEDITION.name}
        <span>{new URL(link).host}</span>
      </p>
    </article>,
    document.body,
  );
}
