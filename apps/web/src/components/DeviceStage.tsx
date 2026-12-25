import { formatNumber, termFor, type Language, type MessageKey } from "@questify/shared";
import type { ReactElement, ReactNode } from "react";
import { DeviceMark } from "#src/components/DeviceMark.tsx";
import {
  Picture,
  Saying,
  StageHead,
  VenueStage,
  WholeText,
  sized,
} from "#src/components/VenueStage.tsx";
import type { WebArtName } from "#src/lib/art-names.ts";
import type { PairedView } from "#src/lib/device.ts";
import { translatorFor, type Translate } from "#src/lib/language.ts";
import { textFor } from "#src/lib/quests.ts";
import { coinPicture, shutPicture } from "#src/lib/venue-art.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import styles from "#src/components/device.module.css";
import stage from "#src/components/venue.module.css";

/** What a quest pays: the event's own coin and the number beside it, the whole phrase for a screen reader. */
function Reward({
  view,
  points,
  resting,
  language,
  t,
}: Readonly<{
  view: PairedView;
  points: number;
  resting: boolean;
  language: Language;
  t: Translate;
}>) {
  const { currency } = view.terms;
  const score = formatNumber(points, language);
  return (
    <p className={`${styles.points} ${resting ? styles.resting : ""}`}>
      <ArtImage className={styles.coin} src={coinPicture(currency.icon)} draggable={false} />
      <span aria-hidden="true">{score}</span>
      <span className={stage.said}>
        {t("screen.score", { score, currency: termFor(currency, language, points) })}
      </span>
    </p>
  );
}

/** The event, and the quest this device is for: its title and what it pays. */
function DeviceWords({
  view,
  resting,
  language,
  t,
}: Readonly<{ view: PairedView; resting: boolean; language: Language; t: Translate }>) {
  const { quest } = view;
  const title = quest === null ? null : textFor(quest.title, language);
  return (
    <div className={styles.words}>
      <h1 className={stage.eventName}>
        <WholeText text={textFor(view.event.name, language)} />
      </h1>
      {quest === null || title === null ? null : (
        <>
          <h2 className={styles.quest} style={sized(title)} dir="auto">
            {title}
          </h2>
          <Reward view={view} points={quest.points} resting={resting} language={language} t={t} />
        </>
      )}
    </div>
  );
}

/**
 * The screens a person stands in front of (audit of the console and the public pages, spec (g)): one square thing, the
 * station's code or the kiosk's camera, with what it is for beside it. On an upright screen the words stand above it.
 */
export function DeviceStage({
  view,
  language,
  t,
  hint,
  resting = false,
  mark,
  cover,
  children,
}: Readonly<{
  view: PairedView;
  language: Language;
  t: Translate;
  /** What to do here, as a picture and a few words; null while there is nothing to do here. */
  hint: Readonly<{ picture: WebArtName; words: string }> | null;
  /** Nobody can earn anything here at this moment, so what the quest pays steps back. */
  resting?: boolean;
  mark?: ReactNode;
  cover?: ReactNode;
  /** The square thing. */
  children: ReactNode;
}>) {
  return (
    <VenueStage language={language} label={view.label} mark={mark} cover={cover}>
      <div className={styles.device}>
        <DeviceWords view={view} resting={resting} language={language} t={t} />
        {hint === null ? null : (
          <div className={styles.hint}>
            <Picture name={hint.picture} className={styles.hintPicture} />
            <p className={styles.todo}>{hint.words}</p>
          </div>
        )}
        <div className={styles.square}>{children}</div>
      </div>
    </VenueStage>
  );
}

/** The square's place while there is nothing to show in it: a picture, why, and what the team does about it. */
export function EmptySquare({
  picture,
  role,
  children,
  more,
}: Readonly<{
  /** A picture of the Lantern Trail by its name, or a drawing. */
  picture: WebArtName | ReactElement;
  role?: "status" | "alert" | undefined;
  children?: ReactNode;
  more?: ReactNode;
}>) {
  return (
    <div className={styles.empty} role={role}>
      {typeof picture === "string" ? (
        <Picture name={picture} className={styles.emptyPicture} />
      ) : (
        picture
      )}
      {children === undefined ? null : <p className={styles.emptyWords}>{children}</p>}
      {more}
    </div>
  );
}

/** A device that shows nothing of its quest: Questify's own mark after the event, else its picture and why. */
export function ShutStage({
  view,
  shut,
  why,
  language,
}: Readonly<{ view: PairedView; shut: string; why: MessageKey; language: Language }>) {
  if (shut === "event_ended") {
    return (
      <VenueStage whole language={language}>
        <div className={stage.saying}>
          <DeviceMark as="h1" />
        </div>
      </VenueStage>
    );
  }
  const title = view.quest === null ? undefined : textFor(view.quest.title, language);
  return (
    <VenueStage
      whole
      language={language}
      label={view.label}
      head={<StageHead event={textFor(view.event.name, language)} title={title} />}
    >
      <Saying picture={shutPicture(shut)} role="status">
        {translatorFor(language, view.terms)(why)}
      </Saying>
    </VenueStage>
  );
}
