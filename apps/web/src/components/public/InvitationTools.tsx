"use client";

import type { Language } from "@questify/shared";
import { useRef, useState } from "react";
import styles from "#src/components/public/invitation.module.css";
import { appLink } from "#src/lib/app-link.ts";
import { downloadBlob } from "#src/lib/download-text.ts";
import { type CalendarEntry, eventCalendar } from "#src/lib/event-calendar.ts";
import { translatorFor } from "#src/lib/language.ts";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Input } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { MenuPanel, useMenu } from "#src/ui/Menu.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** Copies a text and says so; `kept` is what a browser that refuses to copy leaves the person with. */
function useCopy(text: string, said: string, kept: () => void) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const copy = async (): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      kept();
      return false;
    }
    setCopied(true);
    toast.say(said);
    return true;
  };
  return { copied, copy };
}

/** A text to take by hand, in a browser that refuses to copy. */
const ByHand = ({ name, text }: Readonly<{ name: string; text: string }>) => (
  <Input
    className={styles.byHand}
    dir="ltr"
    readOnly
    value={text}
    aria-label={name}
    ref={(field) => field?.select()}
  />
);

/** The event's code, to type into the app where nothing else opens it. The code itself is the button that copies it. */
export function InvitationCode({ code, language }: Readonly<{ code: string; language: Language }>) {
  const t = translatorFor(language);
  const toast = useToast();
  const value = useRef<HTMLElement>(null);
  const { copied, copy } = useCopy(code, t("trail.codeCopied"), () => {
    if (value.current !== null) window.getSelection()?.selectAllChildren(value.current);
    toast.failed(t("trail.copyManually"));
  });
  return (
    <button
      className={styles.code}
      type="button"
      onClick={() => void copy()}
      aria-label={`${t("trail.copyCode")} ${code}`}
    >
      <span>{t("eventPage.code")}</span>
      <strong dir="ltr" ref={value}>
        {code}
      </strong>
      <Icon name={copied ? "check" : "copy"} />
    </button>
  );
}

/** The main button where neither a browser nor a store can open the event: the code goes into the app by hand. */
export function CopyCode({ code, language }: Readonly<{ code: string; language: Language }>) {
  const t = translatorFor(language);
  const toast = useToast();
  const { copied, copy } = useCopy(code, t("trail.codeCopied"), () =>
    toast.failed(t("trail.copyManually")),
  );
  return (
    <Button variant="primary" onClick={() => void copy()}>
      <Icon name={copied ? "check" : "copy"} />
      {t("trail.copyCode")}
    </Button>
  );
}

/** The iPhone's way in (FR-114): the event's link is copied, then the store opens, and the app offers it at its first start. */
export function OpenStore({
  language,
  link,
  appStoreUrl,
}: Readonly<{ language: Language; link: string; appStoreUrl: string }>) {
  const t = translatorFor(language);
  const toast = useToast();
  const [byHand, setByHand] = useState(false);
  const { copied, copy } = useCopy(link, t("visit.linkCopied"), () => {
    setByHand(true);
    toast.failed(t("eventPage.copyFailed"));
  });
  const press = async () => {
    if (await copy()) window.location.assign(appStoreUrl);
  };
  return (
    <>
      <Button variant="primary" onClick={() => void press()}>
        <Icon name={copied ? "check" : "copy"} />
        {t("eventPage.iphone")}
      </Button>
      {byHand ? <ByHand name={t("visit.copyLink")} text={link} /> : null}
    </>
  );
}

type Shared = Readonly<{ code: string; link: string; language: Language }>;

/** What a friend needs, behind one button: the code, for whoever has the app, and the link, for everybody else. */
function Share({ code, link, language }: Shared) {
  const t = translatorFor(language);
  const toast = useToast();
  const { menu, trigger } = useMenu();
  const [byHand, setByHand] = useState<Readonly<{ name: string; text: string }> | null>(null);
  const copy = async (name: string, text: string, said: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setByHand({ name, text });
      toast.failed(t("eventPage.copyFailed"));
      return;
    }
    setByHand(null);
    toast.say(said);
  };
  const codeName = t("trail.copyCode");
  const linkName = t("visit.copyLink");
  return (
    <>
      <span>
        <Button {...trigger}>
          <Icon name="share" />
          {t("visit.share")}
        </Button>
        <MenuPanel
          menu={menu}
          name={t("visit.share")}
          title={t("visit.share")}
          side="start"
          sections={[
            {
              items: [
                {
                  label: codeName,
                  icon: "ticket",
                  state: (
                    <bdi className={styles.shared} dir="ltr">
                      {code}
                    </bdi>
                  ),
                  select: () => void copy(codeName, code, t("trail.codeCopied")),
                },
                {
                  label: linkName,
                  icon: "copy",
                  select: () => void copy(linkName, link, t("visit.linkCopied")),
                },
              ],
            },
          ]}
        />
      </span>
      {byHand === null ? null : <ByHand {...byHand} />}
    </>
  );
}

/** Saved on this device. The invitation's code and the player's name never enter the calendar. */
function AddToCalendar({
  entry,
  language,
}: Readonly<{ entry: CalendarEntry; language: Language }>) {
  const t = translatorFor(language);
  const download = () => {
    const body = eventCalendar(entry, new Date());
    downloadBlob("event.ics", new Blob([body], { type: "text/calendar;charset=utf-8" }));
  };
  return (
    <Button aria-label={t("trail.calendar")} onClick={download}>
      <Icon name="calendar" />
      {t("visit.calendar")}
    </Button>
  );
}

/**
 * What a guest keeps or passes on, in one row that is the same in both languages: the calendar, the event's code and link,
 * and on a phone the app. A computer has no app to open, so there it is left out.
 */
export function InvitationTools({ entry, ...shared }: Shared & Readonly<{ entry: CalendarEntry }>) {
  const { code, language } = shared;
  const t = translatorFor(language);
  return (
    <div className={styles.tools}>
      <AddToCalendar entry={entry} language={language} />
      <Share {...shared} />
      <ButtonLink
        className={styles.onPhone}
        href={appLink(code, language)}
        aria-label={t("invitePage.open")}
      >
        <Icon name="phone" />
        {t("visit.app")}
      </ButtonLink>
    </div>
  );
}
