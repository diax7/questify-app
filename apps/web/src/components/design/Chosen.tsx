import styles from "#src/components/design/design.module.css";

/** The tick in the corner of the picture or the colour the event has. Inside a `choice` it shows once that is checked. */
export function Chosen() {
  return (
    <span className={styles.chosen} aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path d="m6 12.6 4 4 8-9" />
      </svg>
    </span>
  );
}
