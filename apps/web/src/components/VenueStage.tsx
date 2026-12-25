import type { Language } from "@questify/shared";
import type { CSSProperties, ReactNode } from "react";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";
import type { Translate } from "#src/lib/language.ts";
import { qrDrawing } from "#src/lib/qr.ts";
import { halvesOf, lettersOf, scriptIn } from "#src/lib/text-length.ts";
import { TOWN_LOOKS, TownBackdrop, type TownLook } from "#src/components/TownBackdrop.tsx";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Guide, poseOf } from "#src/ui/Guide.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import styles from "#src/components/venue.module.css";

/** A text's length for the style sheet (`--len`), which sizes the text by it. */
export const sized = (text: string): CSSProperties =>
  ({ "--len": lettersOf(text) }) as CSSProperties;

const SCRIPTS = {
  arabic: styles.arabic,
  latin: styles.latin,
  mixed: `${styles.arabic} ${styles.mixed}`,
} as const;

/** The line, the weight and the width of the letters a text is written in, whatever the page's language is. */
export const scriptOf = (text: string): string => SCRIPTS[scriptIn(text)];

/**
 * A text that is never cut. It stands in one line as large as its box allows, or in two where those come out larger: a
 * name goes on after a word of its own (`halvesOf`), the page's words at any space. A name reads its own way
 * (`dir="auto"`); `sentence` keeps the page's direction around the names in it. The place it stands in gives it its
 * largest sizes and its height (`venue.module.css`, `.whole`).
 */
export function WholeText({
  text,
  sentence = false,
  className = "",
  children,
}: Readonly<{
  text: string;
  sentence?: boolean;
  className?: string | undefined;
  /** The sentence with a part of it set apart; `text` is then only what it is measured by. */
  children?: ReactNode;
}>) {
  const [first, second] = halvesOf(text, sentence);
  const style = {
    "--len": lettersOf(text),
    "--half": Math.max(lettersOf(first), lettersOf(second)),
  } as CSSProperties;
  if (sentence) {
    return (
      <span className={`${styles.whole} ${className}`} style={style}>
        {children ?? text}
      </span>
    );
  }
  return (
    <span className={`${styles.whole} ${scriptOf(text)} ${className}`} style={style} dir="auto">
      {first}
      {second === "" ? null : (
        <>
          <wbr />
          {second}
        </>
      )}
    </span>
  );
}

/**
 * A picture of the Lantern Trail beside words that say the same, so it is silent for a screen reader. The fennec among
 * them is alive (`Guide`).
 */
export function Picture({
  name,
  className,
}: Readonly<{ name: WebArtName; className?: string | undefined }>) {
  const pose = poseOf(name);
  if (pose !== null) {
    return <Guide pose={pose} className={className} />;
  }
  return <ArtImage src={WEB_ART[name]} className={className} draggable={false} />;
}

/** Pictures a page shows later, perhaps when the network is gone: loaded with the page and out of sight until then. */
export function Ready({ names }: Readonly<{ names: readonly WebArtName[] }>) {
  return (
    <div hidden>
      {names.map((name) => (
        <Picture key={name} name={name} />
      ))}
    </div>
  );
}

/** A QR code, black on white in every look, never mirrored right to left. */
export function QrSquare({ text, label }: Readonly<{ text: string; label: string }>) {
  const { size, path } = qrDrawing(text);
  return (
    <svg
      className={styles.qr}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="white" />
      <path d={path} fill="black" />
    </svg>
  );
}

/** The event's code on its cream plate, left to right in both languages. */
export function CodePlate({ code }: Readonly<{ code: string }>) {
  return (
    <p className={styles.plate} style={sized(code)} dir="ltr" lang="en">
      {code}
    </p>
  );
}

/** The top of a venue screen: the event, the scene, and the code people type to join when the event allows it. */
export function StageHead({
  event,
  title,
  code = null,
  mark,
}: Readonly<{
  event: string;
  title?: string | undefined;
  code?: string | null;
  /** That the screen is catching up, beside the title of what may be old by now. */
  mark?: ReactNode;
}>) {
  return (
    <header className={styles.head}>
      <div className={styles.titles}>
        <h1 className={styles.eventName}>
          <WholeText text={event} />
        </h1>
        {title === undefined && mark === undefined ? null : (
          <div className={styles.second}>
            {title === undefined ? null : <h2 className={styles.sceneTitle}>{title}</h2>}
            {mark}
          </div>
        )}
      </div>
      {code === null ? null : <CodePlate code={code} />}
    </header>
  );
}

/** A picture and its words, alone on the screen. */
export function Saying({
  picture,
  as: Tag = "p",
  role,
  children,
  more,
}: Readonly<{
  picture: WebArtName;
  as?: "h1" | "p";
  role?: "status" | "alert" | undefined;
  children: ReactNode;
  more?: ReactNode;
}>) {
  return (
    <div className={styles.saying} role={role}>
      <Picture name={picture} className={styles.sayingPicture} />
      <Tag className={styles.sayingTitle}>{children}</Tag>
      {more}
    </div>
  );
}

/**
 * The strip at the foot of a big screen, as high in every scene and language: one sentence, and before it a picture or a
 * few words (`by`).
 */
export function FootLine({
  picture,
  by,
  children,
}: Readonly<{ picture?: ReactNode; by?: string; children: ReactNode }>) {
  return (
    <div
      className={`${styles.line} ${styles.arrives}`}
      style={by === undefined ? undefined : ({ "--by": lettersOf(by) } as CSSProperties)}
    >
      {by === undefined ? picture : <span className={styles.by}>{by}</span>}
      <p className={styles.lineText}>{children}</p>
    </div>
  );
}

/**
 * What changes by the minute has stopped: said in the strip's place, in letters the last row reads, for the old numbers
 * above it stay larger than any other words (design review of the venue screens, row 3).
 */
export function PausedLine({ t }: Readonly<{ t: Translate }>) {
  return (
    <p className={`${styles.line} ${styles.paused} ${styles.arrives}`} role="status">
      <Icon name="alert" />
      {t("venue.paused")}
    </p>
  );
}

/**
 * The screen has had no answer for a while: it says so, and goes on by itself when one arrives. A sign and no fennec, for
 * the scene may have one of its own (R28).
 */
export function Reconnecting({ t }: Readonly<{ t: Translate }>) {
  return (
    <p className={`${styles.catching} ${styles.arrives}`} role="status">
      <Icon name="alert" />
      {t("device.reconnecting")}
    </p>
  );
}

/** The device's own name, small in the margin: the team knows which screen this is. */
function DeviceLabel({ text }: Readonly<{ text: string | undefined }>) {
  return text === undefined || text === "" ? null : (
    <p className={styles.label}>
      <bdi>{text}</bdi>
    </p>
  );
}

const drifted = (drift: Readonly<{ x: number; y: number }> = { x: 0, y: 0 }): CSSProperties =>
  ({ "--drift-x": drift.x, "--drift-y": drift.y }) as CSSProperties;

/**
 * The night stage every venue screen stands on (audit of the console and the public pages, spec (g)): the town in the
 * dark, the head, what the screen is for, and a line at the foot. `whole` is a big screen: one screen high, never
 * scrolled. `drift` moves the picture a hair with every scene, against burn-in.
 */
export function VenueStage({
  head,
  foot,
  mark,
  label,
  whole,
  look = "dim",
  drift,
  cover,
  language,
  children,
}: Readonly<{
  head?: ReactNode;
  /** The line at the foot. `null` keeps its place empty, so nothing moves when it comes; `undefined` gives it away. */
  foot?: ReactNode;
  /** That the screen is catching up, in the corner of one that has no `StageHead` to say it in. */
  mark?: ReactNode;
  label?: string | undefined;
  whole?: boolean;
  /** How much of the town shows: a veil keeps numbers readable, and lifts for the winners and the quiet scene. */
  look?: TownLook;
  drift?: Readonly<{ x: number; y: number }> | undefined;
  /** What stands over all of it for a moment: the card of a scan. */
  cover?: ReactNode;
  language: Language;
  children: ReactNode;
}>) {
  return (
    <main
      className={`${styles.stage} ${whole ? styles.oneScreen : ""} ${TOWN_LOOKS[look]}`}
      lang={language}
    >
      <TownBackdrop look={look} />
      <div className={styles.frame} style={drifted(drift)}>
        {head}
        <div className={styles.body}>{children}</div>
        {foot === undefined ? null : <footer className={styles.foot}>{foot}</footer>}
      </div>
      {mark === undefined ? null : <div className={styles.corner}>{mark}</div>}
      <DeviceLabel text={label} />
      {cover}
    </main>
  );
}
