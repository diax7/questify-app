import { Wordmark } from "#src/ui/Wordmark.tsx";
import styles from "#src/components/venue.module.css";

/** Questify's own mark on a venue screen: before an event is on it, and after the event has ended. */
export function DeviceMark({ as: Tag = "p" }: Readonly<{ as?: "h1" | "p" }>) {
  return (
    <Tag className={Tag === "h1" ? `${styles.mark} ${styles.markAlone}` : styles.mark}>
      <Wordmark />
    </Tag>
  );
}
