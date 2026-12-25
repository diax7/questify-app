import styles from "#src/ui/surface.module.css";

/**
 * How much waits behind a button that opens the menu, inside that button. The button keeps its plain name; `id` goes to
 * its `aria-describedby`, so the number is read as the button's description.
 */
export function MenuCount({
  id,
  count,
  says,
}: Readonly<{ id: string; count: number; says: string }>) {
  return count <= 0 ? null : (
    <>
      <span className={styles.waiting} aria-hidden="true">
        {count > 99 ? "99+" : count}
      </span>
      <span id={id} hidden>
        {says}
      </span>
    </>
  );
}
