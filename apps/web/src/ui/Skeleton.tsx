import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { SisterPages } from "#src/ui/PageState.tsx";
import styles from "#src/ui/skeleton.module.css";
import surface from "#src/ui/surface.module.css";

export type SkeletonShape = "list" | "form" | "figures";

const PARTS: Readonly<Record<SkeletonShape, readonly string[]>> = {
  list: ["one", "two", "three", "four", "five"],
  form: ["one", "two", "three"],
  figures: ["one", "two", "three", "four"],
};

const LOOK: Readonly<Record<SkeletonShape, string>> = {
  list: styles.list,
  form: styles.form,
  figures: styles.figures,
};

/** The grey shape alone, with nothing for a screen reader. */
function Shape({ shape }: Readonly<{ shape: SkeletonShape }>) {
  return (
    <div className={LOOK[shape]} aria-hidden="true">
      {PARTS[shape].map((part) => (
        <span key={part} className={styles.part}>
          <span className={styles.lead} />
          <span className={styles.line} />
          <span className={styles.tail} />
        </span>
      ))}
    </div>
  );
}

/**
 * What a part of a page shows while its data is on the way: the shape of what is coming (rows, a form, or figures),
 * pulsing in the page's colours. It appears after 150 ms, so an answer that comes at once never flashes grey bars; a
 * screen reader hears `label` ("Loading…") from the start.
 */
export function Skeleton({
  label,
  shape = "list",
}: Readonly<{ label: string; shape?: SkeletonShape }>) {
  return (
    <div role="status" className={styles.wait}>
      <ScreenReaderOnly>{label}</ScreenReaderOnly>
      <Shape shape={shape} />
    </div>
  );
}

/**
 * The same for a whole page: the shape of its title, the tabs of its sister pages, which are known already and stay where
 * they are, then the shape of the rest. It goes inside a shell that stays (a `loading.tsx`), so only the content changes.
 */
export function PageSkeleton({
  label,
  shape = "list",
}: Readonly<{ label: string; shape?: SkeletonShape }>) {
  return (
    <div className={styles.page}>
      <div className={surface.header}>
        <div className={`${styles.wait} ${styles.head}`} aria-hidden="true">
          <span className={styles.title} />
        </div>
        <SisterPages />
      </div>
      <Skeleton label={label} shape={shape} />
    </div>
  );
}
