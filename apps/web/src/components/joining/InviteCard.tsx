"use client";

import type { Language } from "@questify/shared";
import { useEffect, useState } from "react";
import { EventCover } from "#src/components/event/EventCover.tsx";
import styles from "#src/components/joining/joining.module.css";
import { Poster } from "#src/components/joining/Poster.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useCopy } from "#src/components/organizer/use-copy.ts";
import { LanguageKeys } from "#src/components/phone/LanguageKeys.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { downloadBlob } from "#src/lib/download-text.ts";
import type { EventView } from "#src/lib/events.ts";
import type { Invite } from "#src/lib/join-invite.ts";
import { directionOf } from "#src/lib/language.ts";
import { qrSvgFile } from "#src/lib/qr.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";
import { QrImage } from "#src/ui/QrImage.tsx";
import { CodeText } from "#src/ui/Text.tsx";

/** The link as a chat shows it once it is sent: its picture, the event's name, where and when. */
function InChat({
  organizerId,
  event,
  invitation: { spoken, name, about, link, byLink },
}: Readonly<{ organizerId: string; event: EventView; invitation: Invite }>) {
  return (
    <div className={styles.chat} lang={spoken} dir={directionOf(spoken)}>
      <div className={styles.picture}>
        <EventCover
          organizerId={organizerId}
          eventId={event.id}
          name={event.name}
          banner={event.branding?.banner}
        />
      </div>
      <strong>{name}</strong>
      <span>{about}</span>
      {byLink ? (
        <span className={styles.link}>
          <bdi dir="ltr">{link}</bdi>
        </span>
      ) : null}
    </div>
  );
}

/** Whether this browser can hand a link to the other apps of the device; known once the page is there. */
function useShare(): boolean {
  const [can, setCan] = useState(false);
  useEffect(() => setCan(typeof navigator.share === "function"), []);
  return can;
}

/** The link's own buttons: to another app where the device can, and as a poster. */
function Ways({
  language,
  invitation: { name, link, byLink, byQr, spoken },
}: Readonly<{ language: Language; invitation: Invite }>) {
  const t = useTranslator(language);
  const shares = useShare() && byLink;
  return (
    <div className={styles.ways}>
      {shares ? (
        <Button
          onClick={() => {
            // Closing the device's own sheet is an answer too.
            navigator.share({ title: name, url: link }).catch(() => undefined);
          }}
        >
          <Icon name="share" />
          {t("studio.row.share")}
        </Button>
      ) : null}
      <Button onClick={() => window.print()}>
        <Icon name="file" />
        {t("office.poster")}
      </Button>
      {byQr ? (
        <Button
          onClick={() =>
            downloadBlob(
              `questify-${spoken}.svg`,
              new Blob([qrSvgFile(link)], { type: "image/svg+xml" }),
            )
          }
        >
          {t("office.downloadQr")}
        </Button>
      ) : null}
    </div>
  );
}

/** The code to scan and the code to type, each where the event is joined that way. */
function Codes({
  language,
  invitation: { link, code, byQr },
}: Readonly<{ language: Language; invitation: Invite }>) {
  const t = useTranslator(language);
  const copy = useCopy(language);
  return (
    <div className={styles.codes}>
      {byQr ? <QrImage text={link} label={t("events.join.qr")} /> : null}
      {code === null ? null : (
        <div className={styles.code} role="group" aria-label={t("events.join.code")}>
          <CodeText dir="ltr">{code}</CodeText>
          <IconButton icon="copy" label={t("rehearsal.copy")} onClick={() => void copy(code)} />
        </div>
      )}
    </div>
  );
}

/**
 * What the organizer sends out, ready to go: the link as people see it in a chat, the code to scan or to type, and the
 * poster for the door, all three in the language they are invited in.
 */
export function InviteCard({
  language,
  organizerId,
  event,
  invitation,
  speak,
}: Readonly<{
  language: Language;
  organizerId: string;
  event: EventView;
  invitation: Invite;
  /** Chooses the language of the invitation. */
  speak: (language: Language) => void;
}>) {
  const t = useTranslator(language);
  return (
    <PagePart
      title={t("office.invitation")}
      aside={
        <>
          {invitation.opens ? null : <Badge>{t("office.opensLater")}</Badge>}
          <LanguageKeys
            label={t("office.posterLanguage")}
            value={invitation.spoken}
            choose={speak}
          />
        </>
      }
    >
      <div className={styles.invite}>
        <InChat organizerId={organizerId} event={event} invitation={invitation} />
        <Codes language={language} invitation={invitation} />
        <Ways language={language} invitation={invitation} />
      </div>
      <Poster organizerId={organizerId} event={event} invitation={invitation} />
    </PagePart>
  );
}
