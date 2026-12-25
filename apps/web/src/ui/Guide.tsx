import { blinks, GUIDE_LIDS, type BlinkingPose } from "@questify/shared";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import styles from "#src/ui/guide.module.css";

/** What the fennec is doing, as in the app (`apps/app/src/art/Guide.tsx`). */
export type WebPose = WebArtName extends infer Name
  ? Name extends `guide-${infer What}`
    ? Exclude<What, "wave-b">
    : never
  : never;

/** The pose behind a picture's name, or null when the picture is not the fennec. */
export function poseOf(name: WebArtName): WebPose | null {
  return name.startsWith("guide-") ? (name.slice("guide-".length) as WebPose) : null;
}

const percent = (part: number) => `${part * 100}%`;

function Lids({ pose }: Readonly<{ pose: BlinkingPose }>) {
  const { x, y, width, height } = GUIDE_LIDS[pose];
  const place = {
    left: percent(x),
    top: percent(y),
    width: percent(width),
    height: percent(height),
  };
  return <ArtImage className={styles.lids} src={WEB_ART[`lids-${pose}`]} style={place} />;
}

/**
 * The fennec on a web page: the same poses as in the app, and it blinks and waves like there. Decorative; the words
 * beside it say what is going on. Give it a `side` in pixels, or a class that sets its width.
 */
export function Guide({
  pose,
  side,
  className,
}: Readonly<{ pose: WebPose; side?: number; className?: string | undefined }>) {
  const waves = pose === "wave";
  const names = [styles.guide, pose === "point" ? styles.points : "", className ?? ""];
  return (
    <span
      className={names.filter(Boolean).join(" ")}
      style={side === undefined ? undefined : { width: side }}
      aria-hidden="true"
    >
      <ArtImage
        className={waves ? `${styles.picture} ${styles.resting}` : styles.picture}
        src={WEB_ART[`guide-${pose}`]}
      />
      {waves ? (
        <ArtImage className={`${styles.picture} ${styles.raised}`} src={WEB_ART["guide-wave-b"]} />
      ) : null}
      {blinks(pose) ? <Lids pose={pose} /> : null}
    </span>
  );
}
