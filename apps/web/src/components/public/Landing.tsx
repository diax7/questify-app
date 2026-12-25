import type { Language, MessageKey } from "@questify/shared";
import { Suspense, type CSSProperties } from "react";
import { JoinCodeForm } from "#src/components/public/JoinCodeForm.tsx";
import { NightTown } from "#src/components/public/NightTown.tsx";
import { OPEN_EVENTS, OpenEvents, OpenEventsLink } from "#src/components/public/OpenEvents.tsx";
import { PhoneScreen } from "#src/components/public/PhoneScreen.tsx";
import { Stores } from "#src/components/public/Stores.tsx";
import styles from "#src/components/public/landing.module.css";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";
import { translatorFor } from "#src/lib/language.ts";
import { APP_SCREENS, DASHBOARD_SCREEN, type AppScreen } from "#src/lib/site-pictures.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Guide } from "#src/ui/Guide.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";

type Props = Readonly<{ language: Language }>;

/** The first thing anyone sees: the town at night, the promise in one line, and the one field to begin with. */
function Hero({ language }: Props) {
  return (
    <div className={styles.hero}>
      <NightTown />
      <div className={styles.heroBody}>
        <div className={styles.words}>
          <PageHeader title={translatorFor(language)("visit.headline")} />
          <div className={styles.enter}>
            <JoinCodeForm language={language} />
            <Suspense fallback={null}>
              <OpenEventsLink language={language} from="first" />
            </Suspense>
          </div>
          <div className={styles.stores}>
            <Stores language={language} />
          </div>
        </div>
        <Guide pose="wave" className={styles.guide} />
      </div>
    </div>
  );
}

const STEPS = [
  { art: "quest-scan", word: "visit.scan", screen: "door" },
  { art: "tab-quests", word: "visit.play", screen: "trail" },
  { art: "tab-rewards", word: "visit.win", screen: "prize" },
] as const satisfies readonly Readonly<{
  art: WebArtName;
  word: MessageKey;
  screen: AppScreen;
}>[];

/** The dotted trail from one step's picture to the next one's. */
const Trail = () => (
  <svg className={styles.trail} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 0C0 50 100 50 100 100" />
  </svg>
);

/** What playing is, in three words, each beside the app's own screen. */
function Steps({ language }: Props) {
  const t = translatorFor(language);
  return (
    <ol className={styles.steps}>
      {STEPS.map(({ art, word, screen }, at) => (
        <li key={word} className={styles.step}>
          <strong className={styles.word}>
            <ArtImage src={WEB_ART[art]} width={88} height={88} loading="lazy" />
            {t(word)}
          </strong>
          <PhoneScreen src={APP_SCREENS[language][screen]} />
          {at + 1 < STEPS.length ? <Trail /> : null}
        </li>
      ))}
    </ol>
  );
}

const PATTERN = { "--pattern": `url(${WEB_ART["pattern-star"]})` } as CSSProperties;

/** For whoever runs events: a quest being written beside what a player sees of it, and the way to do that. */
function Organizers({ language }: Props) {
  const t = translatorFor(language);
  return (
    <section className={styles.organizers} style={PATTERN} aria-labelledby="organizers-title">
      <div className={styles.organizersBody}>
        <ArtImage
          className={styles.tools}
          src={WEB_ART["op-tools"]}
          width={160}
          height={160}
          loading="lazy"
        />
        <div className={styles.invite}>
          <h2 id="organizers-title">{t("visit.run")}</h2>
          <ButtonLink className={styles.start} href={`/${language}/sign-up`}>
            {t("visit.create")}
          </ButtonLink>
        </div>
        <ArtImage
          className={styles.dashboard}
          src={DASHBOARD_SCREEN[language]}
          width={1008}
          height={700}
          loading="lazy"
          decoding="async"
        />
      </div>
    </section>
  );
}

/** Questify's first page for anyone who is not signed in (console-public (c)). */
export function Landing({ language }: Props) {
  return (
    <div className={styles.landing} data-scene="night">
      <Hero language={language} />
      <Steps language={language} />
      <div id={OPEN_EVENTS} className={styles.openPlace}>
        <Suspense fallback={null}>
          <OpenEvents language={language} now={new Date()} />
        </Suspense>
      </div>
      <Organizers language={language} />
    </div>
  );
}
