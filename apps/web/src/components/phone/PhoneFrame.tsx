"use client";

import {
  PREVIEW_STANDINGS,
  type Language,
  type MessageKey,
  type PreviewStanding,
} from "@questify/shared";
import { useRef, useState } from "react";
import { LanguageKeys } from "#src/components/phone/LanguageKeys.tsx";
import styles from "#src/components/phone/phone.module.css";
import type { LivePhone } from "#src/components/phone/usePhone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { WEB_ART } from "#src/lib/art-names.ts";
import { PHONE_SANDBOX } from "#src/lib/phone-line.ts";
import { SITE_PICTURES } from "#src/lib/site-pictures.ts";
import { Button } from "#src/ui/Button.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Select } from "#src/ui/Field.tsx";
import { StateView } from "#src/ui/StateView.tsx";

const STANDINGS: Readonly<Record<PreviewStanding, MessageKey>> = {
  before: "design.phone.before",
  first: "design.phone.first",
  halfway: "design.phone.halfway",
  done: "design.phone.allDone",
  after: "design.phone.after",
};

type Props = Readonly<{
  language: Language;
  phone: LivePhone;
  /** The event could not be read, so there is nothing to show; `retry` reads it again. */
  broken?: Readonly<{ retry: () => void }> | undefined;
}>;

/** What stands over the phone: the moment of the event it shows, and its language. */
function PhoneTools({ language, phone }: Pick<Props, "language" | "phone">) {
  const t = useTranslator(language);
  return (
    <div className={styles.tools}>
      <Select
        aria-label={t("design.phone.show")}
        value={phone.standing}
        onChange={(event) => phone.setStanding(event.target.value as PreviewStanding)}
      >
        {PREVIEW_STANDINGS.map((standing) => (
          <option key={standing} value={standing}>
            {t(STANDINGS[standing])}
          </option>
        ))}
      </Select>
      <LanguageKeys
        label={t("preview.language")}
        value={phone.language}
        choose={phone.setLanguage}
      />
    </div>
  );
}

/**
 * The app itself, in a page of its own that can do nothing but draw (ADR-864). Tab goes past it: it has some thirty stops,
 * and a sheet that is open in it keeps the focus, so Save, which comes after it, could not be reached.
 */
function App({ title, phone }: Readonly<{ title: string; phone: LivePhone }>) {
  const { awake, key, src, ref, loaded } = phone.frame;
  return awake ? (
    <iframe
      key={key}
      ref={ref}
      onLoad={loaded}
      className={styles.app}
      title={title}
      src={src}
      sandbox={PHONE_SANDBOX}
      referrerPolicy="no-referrer"
      tabIndex={-1}
    />
  ) : null;
}

/**
 * The phone until the app has drawn itself: the town its Home opens on, where it will stand, and a lantern that breathes on
 * the road. The town lies in daylight only for a player who has done nothing yet, as in the app (`townLight`).
 */
function Start({ standing, loading }: Readonly<{ standing: PreviewStanding; loading: string }>) {
  const town = SITE_PICTURES[standing === "first" ? "town-tall" : "town-tall-night"];
  return (
    <div className={styles.start}>
      <img
        className={styles.town}
        style={{ borderImageSource: `url(${town})` }}
        src={town}
        alt=""
        width={1080}
        height={1920}
      />
      <span className={styles.light}>
        <img src={WEB_ART["lantern-lit"]} alt="" width={165} height={288} />
      </span>
      <ScreenReaderOnly>
        <span role="status">{loading}</span>
      </ScreenReaderOnly>
    </div>
  );
}

/**
 * The app behind its glass, and the keyboard's way into it: a button that is seen while it has the focus. Escape shuts a
 * sheet in there, and Tab leads out again. The page hears nothing of what has the focus in the app, only that it is back.
 */
function Glass({ language, title, phone }: Pick<Props, "language" | "phone"> & { title: string }) {
  const t = useTranslator(language);
  const glass = useRef<HTMLDivElement>(null);
  const [inside, setInside] = useState(false);
  const enter = () => {
    glass.current?.querySelector("iframe")?.focus();
    setInside(true);
    window.addEventListener("focus", () => setInside(false), { once: true });
  };
  return (
    <>
      {phone.line === "ready" ? (
        <button type="button" className={styles.enter} onClick={enter}>
          {t("design.phone.use")}
        </button>
      ) : null}
      <div ref={glass} className={styles.glass} data-inside={inside || undefined} dir="ltr">
        <App title={title} phone={phone} />
      </div>
    </>
  );
}

/**
 * The live phone beside a form: the player app as players will see it, with what is on the page, saved or not. It is a
 * phone and not a picture of one: it can be used, and nothing done in it happens.
 */
export function PhoneFrame({ language, phone, broken }: Props) {
  const t = useTranslator(language);
  const title = t("design.phone.title");
  const line = broken === undefined ? phone.line : "failed";
  return (
    <section className={styles.stand} aria-label={title}>
      <PhoneTools language={language} phone={phone} />
      <div className={styles.phone} data-line={line} aria-busy={line === "starting"}>
        {broken === undefined ? <Glass language={language} title={title} phone={phone} /> : null}
        {line === "starting" ? (
          <Start standing={phone.standing} loading={t("common.loading")} />
        ) : null}
        {line === "failed" ? (
          <div className={styles.failed}>
            <StateView
              alert
              art="guide-repair"
              title={t("design.phone.failed")}
              action={<Button onClick={broken?.retry ?? phone.retry}>{t("common.retry")}</Button>}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
