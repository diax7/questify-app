"use client";

import {
  PREVIEW_STANDINGS,
  type Language,
  type MessageKey,
  type PreviewStanding,
} from "@questify/shared";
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
  /** False on a page that switches its own fields and the phone together: it has the one pair of keys for both. */
  languageKeys?: boolean;
}>;

/** What stands over the phone: the moment of the event it shows, and its language. */
function PhoneTools({
  language,
  phone,
  languageKeys,
}: Pick<Props, "language" | "phone"> & Readonly<{ languageKeys: boolean }>) {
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
      {languageKeys ? (
        <LanguageKeys
          label={t("preview.language")}
          value={phone.language}
          choose={phone.setLanguage}
        />
      ) : null}
    </div>
  );
}

/** The app itself, in a page of its own that can do nothing but draw (ADR-864). */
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
      tabIndex={phone.line === "ready" ? undefined : -1}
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
 * The live phone beside a form: the player app as players will see it, with what is on the page, saved or not. It is a
 * phone and not a picture of one: it can be used, and nothing done in it happens.
 */
export function PhoneFrame({ language, phone, broken, languageKeys = true }: Props) {
  const t = useTranslator(language);
  const title = t("design.phone.title");
  const line = broken === undefined ? phone.line : "failed";
  return (
    <section className={styles.stand} aria-label={title}>
      <PhoneTools language={language} phone={phone} languageKeys={languageKeys} />
      <div className={styles.phone} data-line={line} aria-busy={line === "starting"}>
        <div className={styles.glass} dir="ltr">
          {broken === undefined ? <App title={title} phone={phone} /> : null}
        </div>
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
